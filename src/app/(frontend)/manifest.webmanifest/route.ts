import { getSiteData } from '@/lib/content'

// The "add to home screen" description of the website, with icons from Website → Logo & icons.
export const revalidate = 300

export async function GET() {
  const { settings, brand } = await getSiteData()
  const manifest = {
    name: settings.studioName,
    short_name: "Anita's",
    icons: [
      { src: brand.icon192, sizes: '192x192', type: 'image/png' },
      { src: brand.icon512, sizes: '512x512', type: 'image/png' },
      { src: brand.iconMaskable, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    theme_color: '#7d2d5f',
    background_color: '#f3f5ef',
    display: 'standalone',
    start_url: '/',
  }
  return new Response(JSON.stringify(manifest, null, 2), {
    headers: { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'public, max-age=300' },
  })
}
