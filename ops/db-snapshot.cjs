// Writes a consistent copy of data/content.db to the path given as the first argument (SQLite VACUUM INTO).
// Run from the app folder. Used by db-snapshot.ps1.
const target = process.argv[2]
if (!target) {
  console.error('usage: node ops/db-snapshot.cjs <target.db>')
  process.exit(1)
}
require('@libsql/client')
  .createClient({ url: 'file:./data/content.db' })
  .execute({ sql: 'VACUUM INTO ?', args: [target.replace(/\\/g, '/')] })
  .then(
    () => console.log('ok'),
    (e) => {
      console.error(e.message)
      process.exit(1)
    },
  )
