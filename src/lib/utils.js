import { clsx } from 'clsx'
import { extendTailwindMerge } from 'tailwind-merge'

// Teach tailwind-merge the style.md tokens, otherwise it treats `text-label` (a size)
// and `text-paper` (a colour) as the same group and silently drops one.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      spacing: ['gutter', 'section', 'nav', 'card'],
      radius: ['none', 'sm', 'md', 'full'],
    },
    classGroups: {
      'font-size': [{ text: ['display', 'title', 'heading', 'body', 'small', 'label', 'data', 'wordmark'] }],
      'text-color': [
        { text: ['paper', 'surface', 'ink', 'ink-soft', 'muted', 'faint', 'line', 'line-strong', 'clay', 'ok', 'error'] },
      ],
      shadow: [{ shadow: ['none', 'dialog'] }],
    },
  },
})

export function cn(...inputs) {
  return twMerge(clsx(inputs))
}
