'use client'

import { useRouter } from 'next/navigation'
import { useEffect } from 'react'

/* Live preview, the website side. The admin shows /preview in a frame beside the editor (same address,
   so only same-origin messages count):
   1. this page tells the admin it is ready: { type: 'payload-live-preview', ready: true };
   2. after every save or autosave the admin sends { type: 'payload-document-event' }, and the page
      re-renders on the server with the latest saved draft (router.refresh keeps the scroll position). */
export function LivePreviewListener() {
  const router = useRouter()

  useEffect(() => {
    const origin = window.location.origin
    let timer: ReturnType<typeof setTimeout> | undefined
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== origin) return
      const data = event.data
      if (!data || typeof data !== 'object' || data.type !== 'payload-document-event') return
      // Saves can arrive in quick succession; one refresh for a burst is enough.
      clearTimeout(timer)
      timer = setTimeout(() => router.refresh(), 150)
    }
    window.addEventListener('message', onMessage)

    const admin = window.opener ?? (window.parent !== window ? window.parent : null)
    admin?.postMessage({ type: 'payload-live-preview', ready: true }, origin)

    return () => {
      clearTimeout(timer)
      window.removeEventListener('message', onMessage)
    }
  }, [router])

  return null
}
