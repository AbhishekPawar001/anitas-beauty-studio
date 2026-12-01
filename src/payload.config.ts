import { sqliteAdapter } from '@payloadcms/db-sqlite'
import path from 'path'
import { buildConfig } from 'payload'
import sharp from 'sharp'
import { fileURLToPath } from 'url'

import { Bookings } from './collections/Bookings'
import { BrandFiles } from './collections/BrandFiles'
import { Categories } from './collections/Categories'
import { Media } from './collections/Media'
import { Offers } from './collections/Offers'
import { Pages } from './collections/Pages'
import { Services } from './collections/Services'
import { Users } from './collections/Users'
import { Branding } from './globals/Branding'
import { Settings } from './globals/Settings'
import { refreshWebsiteEndpoint } from './hooks/revalidate'
import { migrations } from './migrations'

const dirname = path.dirname(fileURLToPath(import.meta.url))

const adminOrigins = (process.env.ADMIN_ORIGINS || 'http://localhost:8096')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean)

if (!process.env.PAYLOAD_SECRET || process.env.PAYLOAD_SECRET.length < 32) {
  throw new Error('PAYLOAD_SECRET must be set to a long random value (see .env.example).')
}

export default buildConfig({
  admin: {
    user: Users.slug,
    importMap: { baseDir: path.resolve(dirname) },
    meta: {
      titleSuffix: " · Anita's admin",
      icons: [{ rel: 'icon', type: 'image/svg+xml', url: '/assets/favicon/favicon.svg' }],
    },
    dateFormat: 'd MMM yyyy, h:mm a',
    components: {
      // Studio logo and icon instead of Payload's, and a welcome panel on the dashboard (src/components/admin).
      graphics: {
        Logo: '/components/admin/Graphics#AdminLogo',
        Icon: '/components/admin/Graphics#AdminIcon',
      },
      beforeDashboard: ['/components/admin/Welcome#Welcome'],
    },
  },
  collections: [Pages, Categories, Services, Offers, Bookings, Media, BrandFiles, Users],
  globals: [Settings, Branding],
  // POST /api/refresh-website: lets scheduled publishing refresh the website (src/hooks/revalidate.ts).
  endpoints: [refreshWebsiteEndpoint],
  // Folders for organising photos in the admin (Website → Photos → Browse by folder).
  folders: { browseByFolder: true },
  secret: process.env.PAYLOAD_SECRET,
  // The admin login cookie is only accepted from these addresses.
  csrf: adminOrigins,
  graphQL: { disable: true },
  telemetry: false,
  typescript: { outputFile: path.resolve(dirname, 'payload-types.ts') },
  db: sqliteAdapter({
    client: { url: process.env.DATABASE_URL || 'file:./data/content.db' },
    // Schema changes only ever happen through migrations in src/migrations (never auto-push),
    // and the production server applies any pending ones when it starts.
    push: false,
    migrationDir: path.resolve(dirname, 'migrations'),
    prodMigrations: migrations,
  }),
  sharp,
  upload: { limits: { fileSize: 15_000_000 } },
  // Runs scheduled publishing ("publish this page on Friday 9 AM") once a minute. The page then shows
  // on the website within about a minute of the chosen time.
  jobs: {
    autoRun: [{ cron: '* * * * *', queue: 'default', limit: 10 }],
    shouldAutoRun: () => process.env.NODE_ENV === 'production',
  },
})
