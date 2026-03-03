'use client'

import { useState, useEffect } from 'react'
import { useSession, signIn, signOut } from 'next-auth/react'
import Link from 'next/link'
import Image from 'next/image'
import { NavToggle } from '@/components/navigation/NavToggle'
import { Leaf, ArrowLeft, RefreshCw } from '@/components/ui/Icons'

// Google 'G' SVG logo — used inside the sign-in button
function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        fill="#4285F4"
      />
      <path
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        fill="#34A853"
      />
      <path
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
        fill="#FBBC05"
      />
      <path
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
        fill="#EA4335"
      />
    </svg>
  )
}

export default function AuthenticationPage() {
  const { data: session, status } = useSession()
  const isLoading = status === 'loading'
  const isAuthenticated = status === 'authenticated'

  return (
    <div className="flex min-h-screen flex-col bg-orchard-cream">
      {/* ── Header ── */}
      <header className="sticky top-0 z-10 h-16 flex-shrink-0 border-b border-orchard bg-orchard-parchment px-6">
        <div className="flex h-full items-center justify-between">
          <div className="flex items-center gap-4">
            <NavToggle />
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-orchard-forest text-white">
                <Leaf className="h-5 w-5" />
              </div>
              <div>
                <h1 className="heading-serif text-lg leading-tight">User Authentication</h1>
                <p className="text-xs text-orchard-text-muted">Google Drive Authentication</p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex items-center gap-2 rounded-lg border border-orchard bg-white px-3 py-2 text-sm text-orchard-bark hover:bg-orchard-cream transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Workspace
            </Link>
          </div>
        </div>
      </header>

      {/* ── Main ── */}
      <main className="flex-1 overflow-auto p-6">
        <div className="mx-auto max-w-md">

          {/* Loading state — session is being fetched */}
          {isLoading && (
            <div className="flex items-center justify-center py-24">
              <RefreshCw className="h-6 w-6 animate-spin text-orchard-sage" />
            </div>
          )}

          {/* Signed OUT — show login card */}
          {!isLoading && !isAuthenticated && (
            <div className="rounded-lg border border-orchard bg-white overflow-hidden">
              <div className="bg-orchard-parchment px-6 py-4 border-b border-orchard">
                <h2 className="heading-serif text-base text-orchard-bark">Connect your Google account</h2>
                <p className="text-xs text-orchard-text-muted mt-0.5">
                  Required to access and process files from Google Drive.
                </p>
              </div>
              <div className="px-6 py-8 flex flex-col items-center gap-6">
                {/* Google Drive icon */}
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-orchard-cream border border-orchard">
                  <svg viewBox="0 0 87.3 78" className="h-8 w-8" aria-hidden="true">
                    <path d="M6.6 66.85l3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3L27.5 53H0c0 1.55.4 3.1 1.2 4.5z" fill="#0066DA" />
                    <path d="M43.65 25L29.9 1.2C28.55 2 27.4 3.1 26.6 4.5L1.2 48.5C.4 49.9 0 51.45 0 53h27.5z" fill="#00AC47" />
                    <path d="M73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5H59.8l5.9 11.5z" fill="#EA4335" />
                    <path d="M43.65 25L57.4 1.2C56.05.4 54.5 0 52.95 0H34.35c-1.55 0-3.1.45-4.45 1.2z" fill="#00832D" />
                    <path d="M59.8 53H27.5L13.75 76.8c1.35.8 2.9 1.2 4.45 1.2h50.9c1.55 0 3.1-.4 4.45-1.2z" fill="#2684FC" />
                    <path d="M73.4 26.5L60.7 4.5c-.8-1.4-1.95-2.5-3.3-3.3L43.65 25 59.8 53h27.45c0-1.55-.4-3.1-1.2-4.5z" fill="#FFBA00" />
                  </svg>
                </div>

                <div className="text-center">
                  <p className="text-sm text-orchard-bark font-medium">Sign in with Google</p>
                  <p className="text-xs text-orchard-text-muted mt-1">
                    You'll be redirected to Google to authorise access.
                  </p>
                </div>

                <button
                  onClick={() => signIn('google', { callbackUrl: 'http://localhost:3001/' })}
                  className="flex items-center gap-3 rounded-lg border border-orchard bg-white px-5 py-3 text-sm font-medium text-orchard-bark hover:bg-orchard-cream transition-colors shadow-sm w-full justify-center"
                >
                  <GoogleIcon />
                  Continue with Google
                </button>

                <p className="text-xs text-orchard-text-muted text-center">
                  Orchard will only request read access to your Drive files.
                </p>
              </div>
            </div>
          )}

          {/* Signed IN — show account card */}
          {!isLoading && isAuthenticated && session?.user && (
            <div className="rounded-lg border border-orchard bg-white overflow-hidden">
              <div className="bg-orchard-parchment px-6 py-4 border-b border-orchard">
                <h2 className="heading-serif text-base text-orchard-bark">Connected account</h2>
                <p className="text-xs text-orchard-text-muted mt-0.5">
                  Your Google account is linked and ready to use.
                </p>
              </div>

              <div className="px-6 py-6 flex flex-col gap-6">
                {/* User info row */}
                <div className="flex items-center gap-4">
                  {session.user.image ? (
                    <Image
                      src={session.user.image}
                      alt={session.user.name ?? 'User avatar'}
                      width={48}
                      height={48}
                      className="rounded-full border border-orchard"
                    />
                  ) : (
                    // Fallback initials avatar if Google doesn't return a photo
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-orchard-forest text-white text-sm font-semibold border border-orchard">
                      {session.user.name?.charAt(0).toUpperCase() ?? '?'}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-orchard-bark truncate">{session.user.name}</p>
                    <p className="text-xs text-orchard-text-muted truncate">{session.user.email}</p>
                  </div>
                  {/* Small "connected" badge */}
                  <span className="ml-auto shrink-0 inline-flex items-center gap-1.5 rounded-full bg-green-50 border border-green-200 px-2.5 py-1 text-xs font-medium text-green-700">
                    <span className="h-1.5 w-1.5 rounded-full bg-green-500" />
                    Connected
                  </span>
                </div>

                {/* Divider */}
                <div className="border-t border-orchard/50" />

                {/* Sign out */}
                <div className="flex items-center justify-between">
                  <p className="text-xs text-orchard-text-muted">
                    Remove access to your Google account.
                  </p>
                  <button
                    onClick={() => signOut()}
                    className="flex items-center gap-2 rounded-lg border border-red-200 bg-white px-4 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors"
                  >
                    Sign out
                  </button>
                </div>
              </div>
            </div>
          )}

        </div>
      </main>
    </div>
  )
}