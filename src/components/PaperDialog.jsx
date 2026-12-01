import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'

export default function PaperDialog({ children }) {
  return (
    <Dialog>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Why white paper?</DialogTitle>
          <DialogDescription>
            Cameras shift colour with every light. Paper is a known white, so the scan can measure the shift and remove
            it.
          </DialogDescription>
        </DialogHeader>
        <dl className="border-t border-line text-small">
          <div className="flex items-baseline justify-between border-b border-line py-3">
            <dt>Without paper</dt>
            <dd className="font-mono text-data text-muted">up to 22 ΔE off</dd>
          </div>
          <div className="flex items-baseline justify-between border-b border-line py-3">
            <dt>With paper</dt>
            <dd className="font-mono text-data text-muted">about 1 ΔE off</dd>
          </div>
        </dl>
      </DialogContent>
    </Dialog>
  )
}
