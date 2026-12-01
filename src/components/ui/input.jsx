import * as React from "react"
import { cn } from "@/lib/utils"

function Input({ className, type, ...props }) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-7 w-full min-w-0 rounded-none border-0 border-b border-line-strong bg-transparent px-0 text-body text-ink transition-colors outline-none placeholder:text-faint",
        "focus-visible:border-clay focus-visible:outline-none",
        "disabled:cursor-not-allowed disabled:opacity-25 aria-invalid:border-error",
        className
      )}
      {...props}
    />
  )
}

export { Input }
