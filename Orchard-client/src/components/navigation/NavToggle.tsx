'use client'

import { useOrchard } from '@/context/OrchardContext'
import { Menu } from '@/components/ui/Icons'

export function NavToggle() {
  const { setNavDrawerOpen } = useOrchard()

  return (
    <button
      onClick={() => setNavDrawerOpen(true)}
      className="rounded-lg p-2 text-orchard-sage hover:bg-orchard-moss/20 hover:text-orchard-forest transition-colors"
      aria-label="Open navigation menu"
    >
      <Menu className="h-5 w-5" />
    </button>
  )
}
