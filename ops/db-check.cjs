// Checks a database copy: SQLite integrity check plus row counts. Prints one JSON line; exit code 1
// if the copy is damaged. Usage (from the app folder): node ops/db-check.cjs <file.db>
const file = process.argv[2]
if (!file) {
  console.error('usage: node ops/db-check.cjs <file.db>')
  process.exit(1)
}
const db = require('@libsql/client').createClient({ url: 'file:' + file.replace(/\\/g, '/') })
const count = async (t) => Number((await db.execute(`select count(*) as n from "${t}"`)).rows[0].n)
;(async () => {
  const integrity = String(Object.values((await db.execute('pragma integrity_check')).rows[0])[0])
  const out = {
    integrity,
    pages: await count('pages'),
    categories: await count('categories'),
    services: await count('services'),
    offers: await count('offers'),
    bookings: await count('bookings'),
    photos: await count('media'),
    users: await count('users'),
  }
  console.log(JSON.stringify(out))
  if (integrity !== 'ok' || out.pages === 0 || out.services === 0) process.exit(1)
})().catch((e) => {
  console.error(e.message)
  process.exit(1)
})
