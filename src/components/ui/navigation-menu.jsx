import * as React from "react"
import { NavigationMenu as NavigationMenuPrimitive } from "radix-ui"
import { cn } from "@/lib/utils"

function NavigationMenu({ className, children, ...props }) {
  return (
    <NavigationMenuPrimitive.Root data-slot="navigation-menu" className={cn("relative flex items-center", className)} {...props}>
      {children}
    </NavigationMenuPrimitive.Root>
  )
}

function NavigationMenuList({ className, ...props }) {
  return (
    <NavigationMenuPrimitive.List
      data-slot="navigation-menu-list"
      className={cn("flex list-none items-center gap-5", className)}
      {...props}
    />
  )
}

function NavigationMenuItem({ className, ...props }) {
  return <NavigationMenuPrimitive.Item data-slot="navigation-menu-item" className={cn("relative", className)} {...props} />
}

function NavigationMenuLink({ className, ...props }) {
  return (
    <NavigationMenuPrimitive.Link
      data-slot="navigation-menu-link"
      className={cn(
        "relative flex cursor-pointer items-baseline gap-1 py-2 text-label text-muted uppercase transition-colors hover:text-ink",
        "data-[active]:text-ink data-[active]:after:absolute data-[active]:after:inset-x-0 data-[active]:after:bottom-[2px] data-[active]:after:h-px data-[active]:after:bg-clay",
        className
      )}
      {...props}
    />
  )
}

export { NavigationMenu, NavigationMenuList, NavigationMenuItem, NavigationMenuLink }
