import { useSession } from 'next-auth/react'
import { useCallback, useEffect, useRef } from 'react'

const GOOGLE_API_KEY = process.env.NEXT_PUBLIC_GOOGLE_API_KEY!

// Supported MIME types — PDF only to match existing dropzone
const SUPPORTED_MIME_TYPES = ['application/pdf']

interface UseGooglePickerOptions {
  onFilesSelected: (files: File[]) => void
  onError?: (error: string) => void
  folderId?: string | null
}

// Extracts the folder ID from a Google Drive folder URL
// e.g. https://drive.google.com/drive/folders/1ABC123xyz → "1ABC123xyz"
export function extractDriveFolderId(url: string | null | undefined): string | null {
  if (!url) return null
  const match = url.match(/\/folders\/([a-zA-Z0-9_-]+)/)
  return match ? match[1] : null
}

export function useGooglePicker({ onFilesSelected, onError, folderId }: UseGooglePickerOptions) {
  const { data: session } = useSession()
  const pickerApiLoaded = useRef(false)

  // Load the Google API script once on mount
  useEffect(() => {
    if (typeof window === 'undefined') return
    if (document.getElementById('google-api-script')) return

    const script = document.createElement('script')
    script.id = 'google-api-script'
    script.src = 'https://apis.google.com/js/api.js'
    script.onload = () => {
      window.gapi.load('picker', () => {
        pickerApiLoaded.current = true
      })
    }
    document.body.appendChild(script)
  }, [])

  const openPicker = useCallback(async () => {
    const accessToken = (session as any)?.accessToken
    if (!accessToken) {
      onError?.('Not authenticated with Google. Please sign in first.')
      return
    }

    if (!pickerApiLoaded.current) {
      onError?.('Google Picker is still loading. Please try again.')
      return
    }

    const mimeTypes = SUPPORTED_MIME_TYPES.join(',')

    const builder = new window.google.picker.PickerBuilder()
      .setOAuthToken(accessToken)
      .setDeveloperKey(GOOGLE_API_KEY)
      .setSelectableMimeTypes(mimeTypes)
      .enableFeature(window.google.picker.Feature.MULTISELECT_ENABLED)
      .enableFeature(window.google.picker.Feature.SUPPORT_DRIVES)

    if (folderId) {
      // Tab 1 — Matter folder view with full tree navigation enabled.
      // setParent scopes the starting location to the matter folder.
      // NAV_HIDDEN is NOT set so the left-hand folder tree is visible,
      // allowing users to navigate up to parent folders or My Drive.
      const matterFolderView = new window.google.picker.DocsView()
        .setMimeTypes(mimeTypes)
        .setIncludeFolders(true)       // show folders in the tree so user can navigate
        .setSelectFolderEnabled(false) // but folders can't be selected as files
        .setParent(folderId)           // open at the matter folder initially

      // Tab 2 — Full My Drive so user can browse anywhere
      const myDriveView = new window.google.picker.DocsView()
        .setMimeTypes(mimeTypes)
        .setIncludeFolders(true)
        .setSelectFolderEnabled(false)

      // Tab 3 — Shared with Me
      const sharedWithMeView = new window.google.picker.DocsView()
        .setMimeTypes(mimeTypes)
        .setOwnedByMe(false)
        .setIncludeFolders(true)
        .setSelectFolderEnabled(false)

      // Tab 4 — Shared Drives
      const sharedDriveView = new window.google.picker.DocsView()
        .setMimeTypes(mimeTypes)
        .setEnableDrives(true)
        .setIncludeFolders(true)
        .setSelectFolderEnabled(false)

      builder
        .addView(matterFolderView)
        .addView(myDriveView)
        .addView(sharedWithMeView)
        .addView(sharedDriveView)
        .setTitle('Select files from matter folder')
    } else {
      // No folder linked — generic picker with all views
      const myDriveView = new window.google.picker.DocsView()
        .setMimeTypes(mimeTypes)
        .setIncludeFolders(true)
        .setSelectFolderEnabled(false)

      const sharedWithMeView = new window.google.picker.DocsView()
        .setMimeTypes(mimeTypes)
        .setOwnedByMe(false)
        .setIncludeFolders(true)
        .setSelectFolderEnabled(false)

      const sharedDriveView = new window.google.picker.DocsView()
        .setMimeTypes(mimeTypes)
        .setEnableDrives(true)
        .setIncludeFolders(true)
        .setSelectFolderEnabled(false)

      builder
        .addView(myDriveView)
        .addView(sharedWithMeView)
        .addView(sharedDriveView)
        .setTitle('Select files from Google Drive')
    }

    const picker = builder
      .setCallback(async (data: any) => {
        if (data.action !== window.google.picker.Action.PICKED) return

        const docs = data.docs as Array<{ id: string; name: string; mimeType: string }>

        // Filter out any folders that might slip through
        const fileDocsOnly = docs.filter(d => d.mimeType !== 'application/vnd.google-apps.folder')

        try {
          const files = await Promise.all(
            fileDocsOnly.map(async (doc) => {
              const res = await fetch(
                `https://www.googleapis.com/drive/v3/files/${doc.id}?alt=media&supportsAllDrives=true`,
                { headers: { Authorization: `Bearer ${accessToken}` } }
              )
              if (!res.ok) throw new Error(`Failed to download ${doc.name}`)
              const blob = await res.blob()
              return new File([blob], doc.name, { type: doc.mimeType })
            })
          )
          onFilesSelected(files)
        } catch (err: any) {
          onError?.(err.message || 'Failed to download files from Google Drive')
        }
      })
      .build()

    picker.setVisible(true)
  }, [session, onFilesSelected, onError, folderId])

  return { openPicker }
}