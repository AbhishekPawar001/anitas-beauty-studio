import React from 'react'

export const metadata = {
  title: "2-step login · Anita's admin",
  robots: { index: false, follow: false },
  icons: [{ rel: 'icon', url: '/assets/favicon/favicon.svg', type: 'image/svg+xml' }],
}

const css = `
:root { --bg:#f3f5ef; --card:#fff; --ink:#2a1429; --muted:#6b5a69; --line:#d9dccf; --accent:#7d2d5f; --err:#b3261e; --ok:#2f7d52; color-scheme: light; }
@media (prefers-color-scheme: dark) { :root { --bg:#171016; --card:#221821; --ink:#f3ebf1; --muted:#bfaebb; --line:#3b2e38; --accent:#e08fbd; --err:#ff8a80; --ok:#6fcf97; color-scheme: dark; } }
* { box-sizing: border-box; }
body { margin:0; min-height:100vh; display:grid; place-items:center; background:var(--bg); color:var(--ink); font:16px/1.55 system-ui, "Segoe UI", sans-serif; padding:16px; }
.card { width:100%; max-width:440px; background:var(--card); border:1px solid var(--line); border-radius:16px; padding:28px; display:grid; gap:14px; }
.logo-dark { display:none; } @media (prefers-color-scheme: dark) { .logo-light { display:none; } .logo-dark { display:block; } }
h1 { font-size:1.35rem; margin:4px 0 0; } p { margin:0; } .muted { color:var(--muted); font-size:.92rem; }
.err { color:var(--err); font-weight:600; } .ok { color:var(--ok); font-weight:600; }
form { display:grid; gap:12px; margin:0; }
input[name=code] { font-size:1.6rem; letter-spacing:.35em; text-align:center; padding:12px; border:1px solid var(--line); border-radius:10px; background:var(--bg); color:var(--ink); width:100%; }
.btn { display:inline-block; text-align:center; background:var(--accent); color:#fff; border:0; border-radius:999px; padding:12px 20px; font:inherit; font-weight:600; cursor:pointer; text-decoration:none; }
@media (prefers-color-scheme: dark) { .btn { color:#2a1429; } }
.link { background:none; border:0; color:var(--accent); font:inherit; padding:0; cursor:pointer; text-decoration:underline; justify-self:start; }
.qr { background:#fff; border-radius:12px; padding:10px; justify-self:center; width:240px; height:240px; } .qr svg { width:100%; height:100%; display:block; }
.key { font-family:ui-monospace, Consolas, monospace; font-size:1.05rem; letter-spacing:.08em; word-break:break-all; background:var(--bg); border:1px solid var(--line); border-radius:8px; padding:8px 10px; }
ol { margin:0; padding-left:1.2rem; display:grid; gap:10px; }
table { width:100%; border-collapse:collapse; font-size:.92rem; } td { padding:6px 4px; border-top:1px solid var(--line); vertical-align:middle; }
`

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN">
      <body>
        <style dangerouslySetInnerHTML={{ __html: css }} />
        <main className="card">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="logo-light" src="/assets/brand/logo-horizontal.svg" alt="Anita's Beauty Studio" width={160} height={48} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="logo-dark" src="/assets/brand/logo-horizontal-dark.svg" alt="Anita's Beauty Studio" width={160} height={48} />
          {children}
        </main>
      </body>
    </html>
  )
}
