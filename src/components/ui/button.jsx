import * as React from "react"
import { cva } from "class-variance-authority"
import { Slot } from "radix-ui"
import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap transition-colors outline-none disabled:pointer-events-none",
  {
    variants: {
      variant: {
        primary:
          "rounded-sm border border-ink bg-ink text-label text-paper uppercase hover:border-ink-soft hover:bg-ink-soft disabled:border-line-strong disabled:bg-transparent disabled:text-faint",
        outline:
          "rounded-sm border border-ink bg-transparent text-label text-ink uppercase hover:bg-ink hover:text-paper disabled:border-line disabled:text-faint",
        quiet: "text-small text-muted underline-offset-4 hover:text-ink hover:underline",
      },
      size: {
        default: "h-7 px-5",
        sm: "h-6 px-4",
        inline: "h-auto p-0",
      },
    },
    compoundVariants: [{ variant: "quiet", className: "h-auto px-0" }],
    defaultVariants: { variant: "primary", size: "default" },
  }
)

function Button({ className, variant = "primary", size = "default", asChild = false, ...props }) {
  const Comp = asChild ? Slot.Root : "button"
  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
