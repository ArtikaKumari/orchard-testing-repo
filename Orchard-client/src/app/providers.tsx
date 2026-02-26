'use client'

import { ReactNode } from 'react'
import { OrchardProvider } from '@/context/OrchardContext'
import { NavDrawer } from '@/components/navigation/NavDrawer'
import { SessionProvider } from 'next-auth/react'

interface ProvidersProps {
  children: ReactNode
}

export function Providers({ children }: ProvidersProps) {
  return (
    <SessionProvider>
     <OrchardProvider>
        <NavDrawer />
         {children}
     </OrchardProvider>
     </SessionProvider>
  )
}
