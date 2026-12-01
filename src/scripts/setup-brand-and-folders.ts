/* One-time setup (safe to re-run):
   1. Puts the original logo and icon files into Website → Logo & icons, so they can be changed in
      the admin. Skipped if any of its fields is already filled in.
   2. Creates photo folders and files the existing photos into them. Photos already in a folder are
      left where they are.
   Run: npm run payload -- run src/scripts/setup-brand-and-folders.ts */
import config from '@payload-config'
import path from 'path'
import { getPayload } from 'payload'

const payload = await getPayload({ config })
const ctx = { skipRevalidate: true }
const assets = path.resolve(process.cwd(), 'public', 'assets')

// 1. Logo & icons
const branding: any = await payload.findGlobal({ slug: 'branding', depth: 0 })
if (!branding.logo && !branding.logoDark && !branding.icon) {
  const upload = async (file: string, alt: string) =>
    (await payload.create({ collection: 'brand-files', data: { alt }, filePath: path.join(assets, file), context: ctx, overrideAccess: true })).id
  const logo = await upload('brand/logo-horizontal.svg', "Anita's Beauty Studio logo")
  const logoDark = await upload('brand/logo-horizontal-dark.svg', "Anita's Beauty Studio logo, for dark backgrounds")
  const icon = await upload('favicon/android-chrome-512x512.png', "Anita's Beauty Studio icon")
  await payload.updateGlobal({ slug: 'branding', data: { logo, logoDark, icon } as any, context: ctx, overrideAccess: true })
  console.log('Logo & icons: original logo, dark logo and icon added')
} else {
  console.log('Logo & icons: already set, left unchanged')
}

// 2. Photo folders
const folders: Record<string, string[]> = {
  'Home page': ['hero', 'bridal', 'studio', 'home-visit'],
  Categories: ['facials', 'detan', 'nails', 'brows', 'waxing', 'hair'],
  'Makeup packages': ['pkg-party', 'pkg-engagement', 'pkg-bridal', 'pkg-hair', 'pkg-saree'],
  Gallery: ['gallery-1', 'gallery-2', 'gallery-3', 'gallery-4', 'gallery-5', 'gallery-6'],
}
for (const [name, files] of Object.entries(folders)) {
  let folder: any = (await payload.find({ collection: 'payload-folders', where: { name: { equals: name } }, limit: 1, overrideAccess: true })).docs[0]
  if (!folder) folder = await payload.create({ collection: 'payload-folders', data: { name, folderType: ['media'] } as any, context: ctx, overrideAccess: true })
  let moved = 0
  for (const base of files) {
    const photo: any = (await payload.find({ collection: 'media', where: { filename: { equals: `${base}.webp` } }, limit: 1, depth: 0, overrideAccess: true })).docs[0]
    if (photo && !photo.folder) {
      await payload.update({ collection: 'media', id: photo.id, data: { folder: folder.id } as any, context: ctx, overrideAccess: true })
      moved++
    }
  }
  console.log(`Folder "${name}": ${moved} photo(s) filed`)
}
const loose = await payload.count({ collection: 'media', where: { folder: { exists: false } }, overrideAccess: true })
console.log(`Photos not in any folder: ${loose.totalDocs}`)
process.exit(0)
