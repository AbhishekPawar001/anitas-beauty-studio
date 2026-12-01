# Anita's Beauty Studio: website and admin

> **Setting this up on a new PC, or taking it over?** Read **[docs/SETUP.md](docs/SETUP.md)**. It covers
> everything: installation, data, Windows services, Cloudflare, moving day, operations and troubleshooting.

The public website (anitasbeautystudio.in) and its admin panel, in one app:

- **Payload CMS 3**: the admin panel, login, photo uploads, drafts and version history.
- **Next.js 16**: the public pages.
- **SQLite**: one database file, `data/content.db`.

It runs on this PC as the Windows service `AnitasStudioApp` on `127.0.0.1:8096`. The Cloudflare tunnel `anitas-salon` makes it reachable from the internet.

| Address | What |
|---|---|
| `https://anitasbeautystudio.in` | Public website. `/admin` and the private API return 404 here |
| `https://admin.anitasbeautystudio.in/admin` | Admin from anywhere: password, then a 6-digit code from Google Authenticator (2-step login) |
| `http://localhost:8096/admin` | Admin, from this PC only (no code needed) |
| `http://localhost:8096/two-step/setup` | Set up or reset 2-step login. Only works on this PC |

## 2-step login

For requests through Cloudflare to the admin hostname, `src/proxy.ts` refuses every admin page and API call unless the request carries two cookies:
- `payload-token`, the normal password login.
- `abs-2step`, issued by `/two-step/verify` after a correct authenticator code. It is HMAC-bound to that user and login session, and valid for 12 hours.

More rules:
- Authenticator secrets are AES-GCM encrypted in hidden user fields.
- Codes can't be replayed.
- 5 wrong codes lock the account for 15 minutes.
- Password reset, first-user and setup pages return 404 from outside.
- `src/lib/twoStep.ts` has the helpers. `npm run payload -- run src/seed/test-two-step.ts` (with `TEST_BASE`) runs the 26-step end-to-end check.

## Deploying code changes

```
$env:NEXT_DIST_DIR='.next-staging'; npm run build    # build next to the live one
powershell -File ops\deploy.ps1                        # stop, swap, start, health check, auto-rollback
```

## Where things are

| Path | Contents |
|---|---|
| `src/collections`, `src/globals` | Content model: pages, categories, services, offers, bookings inbox, photos, admin users, studio details |
| `src/blocks.ts` | Page sections the admin can stack and reorder |
| `src/lib/menu.ts` | Turns categories and services into bookable price lines. Line ids such as `wax-full-legs-rica` match the old static site |
| `src/proxy.ts` | Keeps `/admin` and the content API off the public hostnames |
| `src/migrations` | Database schema changes. The production server applies pending ones when it starts |
| `src/seed` | One-time import of the old static site (`seed.ts`) and a price-by-price check against it (`verify.ts`) |
| `data/` (not in git) | `content.db`, `media/` (uploaded photos) and `brand/` (logo and icon files). This is what the backups copy |
| `ops/` | Windows service installer |
| `../runtime/node` | Pinned Node.js 24.23.0 used by this app (Payload needs 24.22.3 or newer) |

## Commands

Run these from this folder, with `E:\anitas-beauty-studio\runtime\node` first on `PATH`.

```
npm run build                      # production build (about 1 minute)
npm run migrate:create <name>      # after changing collections/fields, then commit the new migration
npm run migrate                    # apply migrations manually (the service also does this when it starts)
npm run generate:types             # refresh src/payload-types.ts after model changes
npm run seed                       # import the old static site into an empty database
npm run payload -- run src/seed/verify.ts   # compare prices with the old site
npm test                           # unit tests
```

Content edits made in the admin never need a rebuild. Only code changes do: stop the service, build, then start it again.
