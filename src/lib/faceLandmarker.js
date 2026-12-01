import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision'

const BASE = import.meta.env.BASE_URL
let landmarkerPromise

async function create(delegate) {
  const fileset = await FilesetResolver.forVisionTasks(`${BASE}mediapipe/wasm`)
  return FaceLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: `${BASE}models/face_landmarker.task`, delegate },
    runningMode: 'VIDEO',
    numFaces: 1,
  })
}

/** Loads the face model once and reuses it. Falls back to CPU if GPU isn't available. */
export function getFaceLandmarker() {
  if (!landmarkerPromise) {
    landmarkerPromise = create('GPU')
      .catch(() => create('CPU'))
      .catch((err) => {
        landmarkerPromise = undefined
        throw err
      })
  }
  return landmarkerPromise
}
