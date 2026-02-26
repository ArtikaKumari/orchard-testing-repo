'use client'

import { useEffect, useCallback } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useOrchard } from '@/context/OrchardContext'
import { Leaf, Home, Settings, X, ListChecks, Edit2, Cpu, FileText, FileSearch, BookOpen } from '@/components/ui/Icons'
import { cn } from '@/lib/utils'

interface NavLinkProps {
  href: string
  icon: React.ReactNode
  label: string
  active?: boolean
  onClick?: () => void
}

function NavLink({ href, icon, label, active, onClick }: NavLinkProps) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className={cn(
        'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
        active
          ? 'bg-orchard-forest text-white'
          : 'text-orchard-bark hover:bg-orchard-moss/20'
      )}
    >
      {icon}
      <span>{label}</span>
    </Link>
  )
}

export function NavDrawer() {
  const { navDrawerOpen, setNavDrawerOpen } = useOrchard()
  const pathname = usePathname()

  // Close drawer on escape key
  const handleEscape = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape' && navDrawerOpen) {
        setNavDrawerOpen(false)
      }
    },
    [navDrawerOpen, setNavDrawerOpen]
  )

  useEffect(() => {
    document.addEventListener('keydown', handleEscape)
    return () => document.removeEventListener('keydown', handleEscape)
  }, [handleEscape])

  // Prevent body scroll when drawer is open
  useEffect(() => {
    if (navDrawerOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => {
      document.body.style.overflow = ''
    }
  }, [navDrawerOpen])

  const closeDrawer = () => setNavDrawerOpen(false)

  return (
    <>
      {/* Backdrop */}
      <div
        className={cn(
          'fixed inset-0 z-40 bg-black/30 transition-opacity duration-300',
          navDrawerOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        )}
        onClick={closeDrawer}
        aria-hidden="true"
      />

      {/* Drawer */}
      <aside
        className={cn(
          'fixed left-0 top-0 z-50 h-full w-72 bg-orchard-parchment shadow-orchard-lg transition-transform duration-300 ease-out',
          navDrawerOpen ? 'translate-x-0' : '-translate-x-full'
        )}
        aria-label="Navigation drawer"
      >
        {/* Header */}
        <div className="flex h-16 items-center justify-between border-b border-orchard px-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-orchard-forest text-white">
              <Leaf className="h-5 w-5" />
            </div>
            <div>
              <h2 className="heading-serif text-lg leading-tight">Orchard AI</h2>
            </div>
          </div>
          <button
            onClick={closeDrawer}
            className="rounded-lg p-2 text-orchard-sage hover:bg-orchard-moss/20 hover:text-orchard-forest"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex flex-col gap-1 p-4">
          <NavLink
            href="/"
            icon={<Home className="h-5 w-5" />}
            label="Workspace"
            active={pathname === '/'}
            onClick={closeDrawer}
          />
          <NavLink
            href="/management"
            icon={<Settings className="h-5 w-5" />}
            label="Management"
            active={pathname === '/management'}
            onClick={closeDrawer}
          />
          <NavLink
            href="/tasks"
            icon={<ListChecks className="h-5 w-5" />}
            label="Tasks"
            active={pathname === '/tasks'}
            onClick={closeDrawer}
          />
          <NavLink
            href="/templates"
            icon={<BookOpen className="h-5 w-5" />}
            label="Templates"
            active={pathname === '/templates'}
            onClick={closeDrawer}
          />
          <NavLink
            href="/fact-queries"
            icon={<FileSearch className="h-5 w-5" />}
            label="Fact Queries"
            active={pathname === '/fact-queries'}
            onClick={closeDrawer}
          />
          <NavLink
            href="/prompts"
            icon={<Edit2 className="h-5 w-5" />}
            label="Prompts"
            active={pathname === '/prompts'}
            onClick={closeDrawer}
          />
          <NavLink
            href="/ragorch-review"
            icon={<FileText className="h-5 w-5" />}
            label="RAGorch Review"
            active={pathname === '/ragorch-review'}
            onClick={closeDrawer}
          />
          <NavLink
            href="/ragorch"
            icon={<Cpu className="h-5 w-5" />}
            label="RAGorch"
            active={pathname === '/ragorch'}
            onClick={closeDrawer}
          />

        </nav>

        {/* Footer */}
        <div className="absolute bottom-0 left-0 right-0 border-t border-orchard bg-orchard-cream/50 p-4">
          <p className="text-xs text-orchard-text-muted">
            Document Intelligence Platform
          </p>
        </div>
      </aside>
    </>
  )
}
