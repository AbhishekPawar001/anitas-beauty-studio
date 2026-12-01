import React from 'react'

// Placeholder until the public pages are rebuilt (phase 2).
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body>{children}</body>
    </html>
  )
}
