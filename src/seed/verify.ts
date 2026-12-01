/* Checks the imported price list against the old static site, line by line:
   same ids, names, categories, prices and "from" flags, in the same order.
   Run: npm run payload -- run src/seed/verify.ts */
import config from '@payload-config'
import fs from 'fs'
import path from 'path'
import { getPayload } from 'payload'
import vm from 'vm'
import { buildMenu } from '../lib/menu'

const OLD = process.env.OLD_SITE || "C:/Users/user/Downloads/Anita's Beauty Salon"

const payload = await getPayload({ config })
const categories = (await payload.find({ collection: 'categories', sort: '_order', limit: 0, depth: 1 })).docs
const services = (await payload.find({ collection: 'services', sort: '_order', limit: 0, depth: 1 })).docs
const menu = buildMenu(categories, services)

// Old site: run the original data.js + app.js with a stub browser.
const sandbox: any = { window: {}, document: { addEventListener() {} }, localStorage: { getItem: () => null, setItem() {} } }
sandbox.window.addEventListener = () => {}
vm.createContext(sandbox)
vm.runInContext(fs.readFileSync(path.join(OLD, 'assets/data.js'), 'utf8'), sandbox)
sandbox.SALON = sandbox.window.SALON
vm.runInContext('var window = this.window; window.SALON = this.SALON;' + fs.readFileSync(path.join(OLD, 'assets/app.js'), 'utf8'), sandbox)
const old: any[] = sandbox.window.Anita.services()

const problems: string[] = []
if (old.length !== menu.lines.length) problems.push(`count: old ${old.length}, new ${menu.lines.length}`)
old.forEach((o, i) => {
  const n = menu.lines[i]
  if (!n) return problems.push(`missing ${o.id}`)
  const diffs = (['id', 'name', 'price', 'from'] as const).filter((k) => o[k] !== (n as any)[k])
  if (o.cat !== n.catName) diffs.push('cat' as any)
  const oldImg = path.basename(o.image).replace(/\.\w+$/, '')
  if (!n.image?.url.includes(oldImg)) diffs.push(`image(${oldImg} vs ${n.image?.url})` as any)
  if (diffs.length) problems.push(`#${i} ${o.id}: ${diffs.join(', ')}  old=${JSON.stringify([o.id, o.name, o.price, o.from])} new=${JSON.stringify([n.id, n.name, n.price, n.from])}`)
})
const pages = (await payload.find({ collection: 'pages', limit: 0, depth: 0 })).docs.map((p: any) => `${p.slug} (${p.layout?.length} sections, ${p._status})`)
console.log(`Old lines: ${old.length}  New lines: ${menu.lines.length}  Categories: ${menu.categories.length}`)
console.log('Pages: ' + pages.join(', '))
console.log(problems.length ? 'PROBLEMS:\n' + problems.join('\n') : 'OK: every price, name, id, category, "from" flag and photo matches the old site, in the same order.')
process.exit(problems.length ? 1 : 0)
