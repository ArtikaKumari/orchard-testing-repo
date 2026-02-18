'use client'

import { ReactNode } from 'react'
import { OrchardProvider } from '@/context/OrchardContext'
import { NavDrawer } from '@/components/navigation/NavDrawer'

interface ProvidersProps {
  children: ReactNode
}

export function Providers({ children }: ProvidersProps) {
  return (
    <OrchardProvider>
      <NavDrawer />
      {children}
    </OrchardProvider>
  )
}
