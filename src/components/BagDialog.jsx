import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

export default function BagDialog({ shade, meta, onClose }) {
  return (
    <Dialog open={!!shade} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Added to bag</DialogTitle>
          <DialogDescription className="sr-only">The shade you chose is in your bag.</DialogDescription>
        </DialogHeader>
        {shade && (
          <div className="flex items-center gap-4 border-y border-line py-4">
            <span className="size-7 shrink-0 rounded-full" style={{ background: shade.hex }} />
            <div className="flex flex-col gap-1">
              <p className="font-medium leading-tight">{shade.name}</p>
              <p className="text-small text-muted">{meta}</p>
            </div>
          </div>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button className="w-full">View bag</Button>
          </DialogClose>
          <DialogClose asChild>
            <Button variant="quiet">Keep browsing</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
