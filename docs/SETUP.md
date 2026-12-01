# Anita's Beauty Studio: setup and handover guide

This guide lets a developer set up the complete website on a Windows PC and run it in production:
the public site **anitasbeautystudio.in**, its admin panel, the bookings inbox, and the Cloudflare
configuration that puts it on the internet. It assumes no prior knowledge of the project.

Last checked against the running system: **1 December 2026**.

> **Moving to a new PC right now?** The old PC is already stopped and the site is offline until the
> new PC is connected. Go straight to
> [section 6, "Where the move stands"](#where-the-move-stands-1-december-2026-1128-pm-india-time).

**Contents**

1. [How it works](#1-how-it-works)
2. [What you need](#2-what-you-need)
3. [Folder layout](#3-folder-layout)
4. [Setting up the new PC, step by step](#4-setting-up-the-new-pc-step-by-step)
5. [Cloudflare: complete configuration](#5-cloudflare-complete-configuration)
6. [Moving day: switching from the old PC](#6-moving-day-switching-from-the-old-pc-to-the-new-pc)
7. [The admin panel: quick tour](#7-the-admin-panel-quick-tour)
8. [Day-to-day operations](#8-day-to-day-operations)
9. [Security model](#9-security-model)
10. [Troubleshooting](#10-troubleshooting)
11. [Reference](#11-reference)
12. [Decisions and history](#12-decisions-and-history)

---

## 1. How it works

```
Visitors ──► https://anitasbeautystudio.in, https://www.anitasbeautystudio.in ──┐
Owner    ──► https://admin.anitasbeautystudio.in (admin, password + phone code) ─┤
                                                                                  ▼
                              Cloudflare: DNS, HTTPS certificate, firewall rules
                                                                                  │
                                    Cloudflare Tunnel "anitas-salon" (the PC connects OUT to
                                    Cloudflare; no ports are opened on the router or firewall)
                                                                                  ▼
  Windows PC ── service CloudflaredAnitas (tunnel connector)
             └─ service AnitasStudioApp  →  http://127.0.0.1:8096
                   Next.js 16 (public pages) + Payload CMS 3 (admin, API) in one Node.js app
                   ├─ data\content.db   SQLite database: pages, prices, offers, bookings, admin users
                   ├─ data\media\       uploaded photos
                   └─ data\brand\       logo and icon files (Website → Logo & icons)
```

- **One app does everything.** It serves the public website and the admin panel (`/admin`), and
  receives bookings. All content comes from the database. When something is published in the
  admin, the public pages refresh within about a second; nothing needs rebuilding.
- **Booking flow.** Customers pick services, choose studio or home, a date and a time, and press
  "Place booking". The booking is saved in the admin inbox, with prices recalculated on the server.
  The customer then sends it to the studio's WhatsApp with one tap. There is no online payment in
  the app; payment links are sent manually on WhatsApp.
- **Hosting.** The site runs on an ordinary Windows PC that must stay switched on and online.
  Cloudflare is the only thing exposed to the internet.

| Address | Serves |
|---|---|
| `https://anitasbeautystudio.in`, `https://www.anitasbeautystudio.in` | Public website. `/admin`, `/two-step` and the content API return 404 here. Only photos (`GET /api/media/file/*`), logo and icon files (`GET /api/brand-files/file/*`) and the booking/message form endpoints are reachable |
| `https://admin.anitasbeautystudio.in/admin` | Admin from anywhere: password, then a 6-digit code from Google Authenticator. India-only firewall rule. The website is also visible here, marked `noindex` |
| `http://localhost:8096/admin` | Admin on the PC itself. No phone code needed; this is where 2-step login is set up |

## 2. What you need

### From the current owner

| Item | Why | How |
|---|---|---|
| **Handover package** | Code, database and photos | The owner runs `ops\export-handover.ps1 -IncludeSecrets` on the old PC ([step 1](#step-1-create-the-handover-package-on-the-old-pc)). Transfer it privately, for example on a USB drive |
| **`.env` file** | The secret key. Admin logins and the phone codes depend on it | Included in the package with `-IncludeSecrets`. Without it, every admin user must set up their phone code again ([step 9](#step-9-admin-account-and-2-step-login)) |
| **Cloudflare access** | DNS, tunnel and firewall for the domain | The owner invites you: Cloudflare dashboard → **Manage Account → Members → Invite**. Don't share the owner's password |
| **Admin account** | To sign in to the admin | The owner creates one for you: admin → **Settings → Admin users → Create new**. Role **Owner** or **Sub-admin** |
| **Domain registrar** | The domain `anitasbeautystudio.in` is registered at **Hostinger** (since 22 Nov 2026). Its nameservers point to Cloudflare | Stays with the owner. Only needed for renewal or nameserver changes |

### On the new PC

- Windows 10 or 11, 64-bit, with administrator rights.
- A reliable internet connection.
- About 1.5 GB free on drive **E:**. Another drive works too; see [Folder layout](#3-folder-layout).
- The PC must stay on: no sleep or hibernate, and the lid closed must not suspend it ([step 10](#step-10-keep-the-pc-awake)).
- **Git for Windows** and **cloudflared**. The steps below install both.

## 3. Folder layout

Use exactly these paths and none of the scripts need editing:

```
E:\anitas-beauty-studio\
├─ app\                    the code (git repository)
│  ├─ .env                 secret key and settings (never commit; keep private)
│  ├─ data\content.db      the database
│  ├─ data\media\          uploaded photos (sorted into folders in the admin)
│  ├─ data\brand\          logo and icon files, kept apart from photos
│  ├─ public\assets\       the original logo and icon files, used when Logo & icons is empty
│  ├─ docs\SETUP.md        this guide
│  ├─ ops\                 install, deploy, snapshot and handover scripts
│  └─ src\                 source code (section 11 lists what is where)
├─ runtime\node\           Node.js 24.23.0, portable, used only by this app
├─ runtime\nssm.exe        NSSM, runs the app and the tunnel as Windows services
└─ logs\                   app.out.log, app.err.log, tunnel.log, install logs
E:\Backups\anitas-beauty-studio\   database snapshots and handover packages
C:\ProgramData\cloudflared\anitas-token   the tunnel token (readable only by SYSTEM and Administrators)
```

**Using another drive or folder?** Replace `E:\anitas-beauty-studio` in every script under
`app\ops\` (including `ops\optional\`). Search the folder for that text. Use the same path in the
commands below.

## 4. Setting up the new PC, step by step

Steps 2–10 happen on the new PC. Run the commands in **Windows PowerShell**. Steps marked
**(Administrator)** need PowerShell started with "Run as administrator".

### Step 1: Create the handover package (on the old PC)

The owner runs this on the old PC. It is safe while the site is running:

```powershell
powershell -ExecutionPolicy Bypass -File E:\anitas-beauty-studio\app\ops\export-handover.ps1 -IncludeSecrets
```

It prints the package folder, for example `E:\Backups\anitas-beauty-studio\handover-2026-12-05_1030\`:

| Item | Contents |
|---|---|
| `repo.bundle` | All committed code with full git history |
| `data\content.db` | Consistent copy of the database |
| `data\media\` | The photos |
| `data\brand\` | The logo and icon files |
| `tools\nssm.exe` | NSSM |
| `secrets\.env` | The secret key. Only with `-IncludeSecrets`; keep it private |

> On moving day you make a **final** package after stopping the old site, so no booking is lost.
> See [section 6](#6-moving-day-switching-from-the-old-pc-to-the-new-pc). An earlier package is fine
> for setting up and testing.

Copy the package to the new PC, for example to `D:\handover\`. The commands below assume that location.

### Step 2: Install Git and cloudflared

```powershell
winget install --id Git.Git -e
winget install --id Cloudflare.cloudflared -e
```

Close and reopen PowerShell afterwards so `git` and `cloudflared` are on the PATH.

### Step 3: Install the runtime (Node.js and NSSM)

The app needs **Node.js 24.22.3 or newer** (Payload 3.94 requires it). The app uses its own portable
copy, so the PC's system Node.js (if any) doesn't matter.

```powershell
$rt = 'E:\anitas-beauty-studio\runtime'
New-Item -ItemType Directory -Force $rt, 'E:\anitas-beauty-studio\logs' | Out-Null
$v = 'v24.23.0'; $zip = "node-$v-win-x64.zip"
Invoke-WebRequest "https://nodejs.org/dist/$v/$zip" -OutFile "$rt\$zip" -UseBasicParsing
(Get-FileHash "$rt\$zip" -Algorithm SHA256).Hash
# must print 7F8CB5585B380E593928948C25F94DEDEA987F5F5A8D51FBBF3B2A1511CC8772
# (official list: https://nodejs.org/dist/v24.23.0/SHASUMS256.txt)
Expand-Archive "$rt\$zip" $rt
Rename-Item "$rt\node-$v-win-x64" 'node'
Remove-Item "$rt\$zip"
& "$rt\node\node.exe" -v          # v24.23.0

Copy-Item 'D:\handover\tools\nssm.exe' "$rt\nssm.exe"
```

If you don't have the package's `tools\nssm.exe`, download **NSSM 2.24-101** from
<https://nssm.cc/download>, then copy `win64\nssm.exe` to `E:\anitas-beauty-studio\runtime\nssm.exe`.
NSSM 2.24-101 is a pre-release build, and it works better on Windows 10/11 than 2.24.

### Step 4: Get the code and install packages

The code is in the private GitHub repository **github.com/AbhishekPawar001/anitas-beauty-studio**
(branch `master`). To get access, the owner adds your GitHub account under the repository's
**Settings → Collaborators → Add people**.

```powershell
git clone https://github.com/AbhishekPawar001/anitas-beauty-studio.git E:\anitas-beauty-studio\app
cd E:\anitas-beauty-studio\app
```

Without GitHub access, clone from the handover package instead:

```powershell
git clone D:\handover\repo.bundle E:\anitas-beauty-studio\app
cd E:\anitas-beauty-studio\app
git remote set-url origin https://github.com/AbhishekPawar001/anitas-beauty-studio.git   # later pushes go to GitHub
```

Then, in either case:

```powershell
$env:Path = "E:\anitas-beauty-studio\runtime\node;$env:Path"   # do this in every new PowerShell window
npm ci
```

`npm ci` takes a few minutes. npm may warn that it skipped the install scripts of `esbuild`; that is
harmless. If you see errors about the Node version, the PATH line above was not run in this window.

### Step 5: The `.env` file

**If you received `secrets\.env`** (recommended): copy it into place, and you're done with this step.

```powershell
Copy-Item 'D:\handover\secrets\.env' 'E:\anitas-beauty-studio\app\.env'
```

**If you didn't receive it**, create a new one. Admin users then have to set up their phone code
again (step 9).

```powershell
cd E:\anitas-beauty-studio\app
Copy-Item .env.example .env
E:\anitas-beauty-studio\runtime\node\node.exe -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
notepad .env     # paste the printed value after PAYLOAD_SECRET=
```

| Variable | Value | Meaning |
|---|---|---|
| `DATABASE_URL` | `file:./data/content.db` | The SQLite database, relative to the app folder |
| `PAYLOAD_SECRET` | 64 random hex characters | Signs admin logins and encrypts the phone-code secrets. **Never change it on a running site.** Changing it signs everyone out and breaks every user's phone codes |
| `ADMIN_ORIGINS` | `https://admin.anitasbeautystudio.in,http://localhost:8096,http://127.0.0.1:8096` | Addresses allowed to use the admin login. The non-local hostname in this list is the admin hostname that the security filter (`src/proxy.ts`) allows from the internet |
| `PUBLIC_HOSTS` | `anitasbeautystudio.in,www.anitasbeautystudio.in` | For reference only; the code doesn't read it. Every hostname that isn't the admin hostname is treated as public |
| `SITE_URL` | `https://anitasbeautystudio.in` | Used for absolute links in link previews (WhatsApp, Facebook), and for "Open the website" on the admin dashboard |
| `INTERNAL_URL` | Leave it out (default `http://127.0.0.1:8096`) | Optional. Where the running website can be reached on this PC; scheduled publishing uses it to refresh the site. Set it only if the website runs on a different port |

### Step 6: Put the data in place

```powershell
cd E:\anitas-beauty-studio\app
New-Item -ItemType Directory -Force data | Out-Null
Copy-Item 'D:\handover\data\content.db' 'data\content.db'
Copy-Item 'D:\handover\data\media' 'data\media' -Recurse
Copy-Item 'D:\handover\data\brand' 'data\brand' -Recurse
```

> **Starting with no data instead?** Skip this step. Step 7 creates an empty database, and the
> first visit to `http://localhost:8096/admin` asks you to create the first (owner) account. Then
> every page, category, service and photo must be entered in the admin. The import script
> `npm run seed` only works with the original static website's files, which are not part of the
> handover, so using the package's database is strongly recommended.

### Step 7: Prepare the database, build and test

```powershell
cd E:\anitas-beauty-studio\app
$env:Path = "E:\anitas-beauty-studio\runtime\node;$env:Path"
npm run migrate        # applies database schema changes ("No migrations to run" is fine)
npm run build          # about 1 minute; reads the database to pre-build the pages
npm start              # http://127.0.0.1:8096
```

While `npm start` is running, open `http://localhost:8096` in a browser; you should see the website. Also
open `http://localhost:8096/admin` and sign in. Then press **Ctrl+C** to stop it.

### Step 8: Install the website as a Windows service (Administrator)

```powershell
powershell -ExecutionPolicy Bypass -File E:\anitas-beauty-studio\app\ops\install-app-service.ps1
```

Expected last line: `OK: http://localhost:8096/admin is answering.` The installer:

- creates the service **AnitasStudioApp**. It starts with Windows, restarts automatically if it
  crashes, and listens only on `127.0.0.1:8096`;
- runs it under its own low-privilege account, **NT SERVICE\AnitasStudioApp**, which may change
  only the app folder and the logs;
- lets the Windows user who ran it start and stop this one service without administrator rights.
  `ops\deploy.ps1` needs this;
- writes logs to `E:\anitas-beauty-studio\logs\app.out.log` and `app.err.log`;
- deploys a waiting build first, if there is one in `.next-staging`.

If the service won't start under its own account, run the installer again with `-RunAsSystem`.
Check `logs\app.err.log` first.

### Step 9: Admin account and 2-step login

- **With the old `.env`:** existing accounts and phone codes work as before.
- **With a new `.env`:** sign in on the PC at `http://localhost:8096/admin` with your email and
  password. Then open `http://localhost:8096/two-step/setup`, click **Reset my 2-step login**, and
  set it up again. Each admin user does this for their own account. An owner can reset another
  user's code on the same page.

**Setting up 2-step login** (each admin user, once per phone, **on the PC itself**):

1. Install **Google Authenticator** on the phone.
2. On the PC, sign in at `http://localhost:8096/admin`, then open `http://localhost:8096/two-step/setup`.
3. In the app, tap **+ → Scan a QR code** and scan the code on screen.
4. Type the 6-digit code and click **Turn on 2-step login**.

Setup only works on the PC. Someone who learns a password can't register their own phone from the internet.

### Step 10: Keep the PC awake

**(Administrator)**:

```powershell
powercfg /change standby-timeout-ac 0
powercfg /change standby-timeout-dc 0
powercfg /change hibernate-timeout-ac 0
powercfg /change hibernate-timeout-dc 0
# laptop: closing the lid does nothing (instead of sleeping)
powercfg /setacvalueindex SCHEME_CURRENT SUB_BUTTONS LIDACTION 0
powercfg /setdcvalueindex SCHEME_CURRENT SUB_BUTTONS LIDACTION 0
powercfg /setactive SCHEME_CURRENT
```

Also keep **Settings → Time & language → Set time automatically** on, because phone codes depend on
the correct time. Set Windows Update **active hours** so restarts happen at night. After a restart,
both services start by themselves.

### Step 10b: Turn on nightly backups

Sign in to OneDrive on the PC first. Then **(Administrator)**:

```powershell
powershell -ExecutionPolicy Bypass -File E:\anitas-beauty-studio\app\ops\install-backup-task.ps1
powershell -ExecutionPolicy Bypass -File E:\anitas-beauty-studio\app\ops\backup.ps1     # first backup now; expect a line starting with OK
```

Details and restoring are in [section 8](#backups-and-restore).

### Step 11: Connect the tunnel

See [section 5.4](#54-the-tunnel-anitas-salon). When the PC **replaces** the old one, follow the
order in [section 6](#6-moving-day-switching-from-the-old-pc-to-the-new-pc).

### Step 12: Check from the internet

Use a phone on mobile data, not the same Wi-Fi:

- [ ] `https://anitasbeautystudio.in` shows the website, and the prices match the admin.
- [ ] `https://anitasbeautystudio.in/admin` shows **Not found** (by design).
- [ ] `https://admin.anitasbeautystudio.in/admin` shows the login. After the password, it asks for the 6-digit code.
- [ ] Change a word in the admin and press **Publish**; it appears on the public site within seconds.
- [ ] Place a test booking: it appears under **Inbox → Bookings & messages**. Delete it afterwards.

### Step 13: Turn on monitoring

Do this once the site works from the internet; before that, the monitor would only report problems.
**(Administrator)**:

```powershell
powershell -ExecutionPolicy Bypass -File E:\anitas-beauty-studio\app\ops\install-monitor-task.ps1
```

If `.env` came from the old PC, it already contains the healthchecks.io ping URL and alerts work
straight away. Otherwise add `-PingUrl https://hc-ping.com/...`. See
[Monitoring and alerts](#monitoring-and-alerts).

## 5. Cloudflare: complete configuration

Everything below is on **dash.cloudflare.com**, in the account that holds the domain, on the **Free**
plan. **Zero Trust / Cloudflare Access is not used**: it requires a payment card even on the free
plan, and the owner chose not to add one. The app's own 2-step login and the firewall rules in 5.5
protect the admin instead.

### 5.1 Account access

Ask the owner to invite you: **Manage Account → Members → Invite**. Give the role the owner is
comfortable with; an administrator role is needed to edit tunnels and security rules.

### 5.2 Domain and DNS

- The domain **anitasbeautystudio.in** is registered at Hostinger. Its nameservers are set to the
  two Cloudflare nameservers shown on the domain's **Overview** page in Cloudflare.
- DNS records (**DNS → Records**): there should be exactly these three, all **Proxied** (orange
  cloud). The tunnel creates them automatically when routes are added:

  | Name | Type | Target |
  |---|---|---|
  | `anitasbeautystudio.in` | CNAME (shown as "Tunnel") | `21232cbf-d35e-460c-87dd-8dc8e1104d38.cfargotunnel.com` |
  | `www` | CNAME (Tunnel) | same |
  | `admin` | CNAME (Tunnel) | same |

  Delete any **A** or **AAAA** record for these names, for example Hostinger's "parking" records.
  They make the domain show a Hostinger parking page instead of the site.
- Records for email (MX/TXT), if any, are unrelated and can stay.

### 5.3 HTTPS

- **SSL/TLS → Edge Certificates → Always Use HTTPS: On**, so `http://` redirects to `https://`.
- Cloudflare provides the certificate. Nothing is installed on the PC, and the PC itself serves plain HTTP on 127.0.0.1.

### 5.4 The tunnel "anitas-salon"

**Networking → Tunnels → anitas-salon** (ID `21232cbf-d35e-460c-87dd-8dc8e1104d38`, remotely managed).

**Routes.** On the **Routes** tab these must be **Published application** routes. Older dashboards
call them **Public Hostname**.

| Subdomain | Domain | Path | Service URL |
|---|---|---|---|
| *(empty)* | `anitasbeautystudio.in` | *(empty)* | `http://localhost:8096` |
| `www` | `anitasbeautystudio.in` | *(empty)* | `http://localhost:8096` |
| `admin` | `anitasbeautystudio.in` | *(empty)* | `http://localhost:8096` |

> The service must be **`http://`**, not `https://`. An HTTPS route gives a **502** error
> ("first record does not look like a TLS handshake") because the app speaks plain HTTP locally.

**The connector (the program on the PC).** Get the tunnel token: open the tunnel and choose
**Edit / Configure** (or the install-connector instructions). The Windows command shown looks like
`cloudflared.exe service install eyJ...`. The long text starting with `eyJ` is the token. **Treat it
like a password.** Anyone who has it can serve this website.

Then install the connector with **one** of these methods:

- **Option A (recommended):** a dedicated NSSM service, with the token in a protected file.
  **(Administrator)**

  ```powershell
  notepad C:\token.txt        # paste the token (or the whole install command), save, close
  powershell -ExecutionPolicy Bypass -File E:\anitas-beauty-studio\app\ops\install-tunnel.ps1 -TokenSource C:\token.txt
  ```

  Expected: `OK: the tunnel is connected to Cloudflare.` The script:
  - moves the token to `C:\ProgramData\cloudflared\anitas-token`, readable only by SYSTEM and Administrators, and deletes `C:\token.txt`;
  - creates the service **CloudflaredAnitas**, which starts after AnitasStudioApp;
  - logs to `E:\anitas-beauty-studio\logs\tunnel.log`.

- **Option B:** Cloudflare's standard service. **(Administrator)**

  ```powershell
  cloudflared.exe service install <TOKEN>
  ```

  This creates a service named **Cloudflared**. Use it only if the PC runs no other Cloudflare
  tunnel, because a second `service install` would overwrite the first.

**Never run the connector on two PCs at the same time.** Cloudflare spreads visitors across every
connected PC. Each PC has its own database, so bookings and edits would end up split between them.
When moving, follow [section 6](#6-moving-day-switching-from-the-old-pc-to-the-new-pc).

To check: the tunnel's status in the dashboard is **Healthy**, and its connectors list shows the new
PC. In `logs\tunnel.log`, look for `Registered tunnel connection` lines; there are normally four.

### 5.5 Security rules (Free plan)

Under **Security → Security rules** (older dashboards: **Security → WAF**), **Create rule**:

**Custom rule: "Admin - India only"**
- When incoming requests match: **Hostname** *equals* `admin.anitasbeautystudio.in` **AND** **Country** *does not equal* **India**.
- Or use **Edit expression**: `(http.host eq "admin.anitasbeautystudio.in" and ip.src.country ne "IN")`
- Action: **Block**, then **Deploy**.
- If the owner travels abroad and needs the admin, switch this rule off temporarily.

**Rate limiting rule: "Admin login attempts"**
- Field **URI Path** *equals* `/api/users/login`. The Free plan only allows matching on the path.
- With the same characteristics: **IP**.
- When rate exceeds: **5** requests per **10 seconds**.
- Action: **Block** for **10 seconds** (the only duration on the Free plan), then **Deploy**.
- The app itself also locks an account for 15 minutes after 5 wrong passwords, and for 15 minutes after 5 wrong phone codes.

### 5.6 Leave these alone

- **No "Cache Everything" or other cache rules for HTML.** Pages must come from the app each time,
  so that admin edits and offers show immediately; currently Cloudflare reports `cf-cache-status: DYNAMIC`.
  Caching the admin could also leak private pages. Cloudflare caching photos and `/_next/static/`
  files is fine and happens by default.
- **Cloudflare Access / Zero Trust:** not used ([section 12](#12-decisions-and-history)).

### 5.7 Starting from scratch (new Cloudflare account or new tunnel)

1. Add the domain to Cloudflare (**Add a domain**, Free plan). At Hostinger, change the domain's nameservers to the two Cloudflare shows.
2. Delete any A/AAAA records for the apex, `www` and `admin` (5.2).
3. **Networking → Tunnels → Create a tunnel → Cloudflared**: give it a name, copy the token, and install the connector (5.4, Option A).
4. Add the three routes from 5.4. Cloudflare creates the DNS records. If a record with the same name already exists, delete it first.
5. Turn on **Always Use HTTPS** (5.3) and create the two security rules (5.5).
6. Run the step 12 checks.

## 6. Moving day: switching from the old PC to the new PC

The aim is that no booking is lost, and the two PCs never serve the site at the same time.

### Where the move stands (1 December 2026, 11:28 PM India time)

**Already done on the old PC (the owner's laptop).** Nothing was deleted; everything was only stopped
and switched off:

| Item | State |
|---|---|
| `AnitasStudioApp` (the website) | Stopped, start type **Disabled** |
| `AnitasBeautySalonWeb` (old static site, standby) | Stopped, start type **Disabled** |
| `CloudflaredAnitas` (tunnel connector) | Stopped, start type **Disabled**, not removed. Its token is still in `C:\ProgramData\cloudflared\anitas-token` |
| Task "Anitas website monitor" | Disabled |
| Task "Anitas nightly backup" | Disabled |

So steps 2 and 4 of the procedure below are done.

- **The data on the old PC is final.** No booking or edit can arrive there any more.
- **The public site is offline.** No PC is connected to the tunnel, so `anitasbeautystudio.in` and the
  admin show **Cloudflare error 530** until the new PC's connector is running (remaining step 3).
- **Code:** GitHub `master` has everything, up to and including commit **70f0344**. That commit added
  live preview, the scheduled-publishing refresh and the dashboard panel (section 7). It changed no
  packages and no database tables.

**Remaining steps, in order:**

1. **Old PC:** make the final package. This is step 3 below; it works with the website stopped. Copy
   it to the new PC privately, for example to `D:\handover-final\`.
2. **New PC:** set it up, or bring it up to date.
   - **Not set up yet:** do steps 2–10 of [section 4](#4-setting-up-the-new-pc-step-by-step) with the
     final package. Cloning from GitHub (step 4) already gives you the latest code.
   - **Already set up from an earlier package:** get the latest code, put the final data in place, and
     deploy. **(Administrator)**:

     ```powershell
     cd E:\anitas-beauty-studio\app
     $env:Path = "E:\anitas-beauty-studio\runtime\node;$env:Path"
     git pull origin master
     git log --oneline -1                  # 70f0344 or newer
     sc.exe stop AnitasStudioApp
     Copy-Item 'D:\handover-final\data\content.db' 'data\content.db' -Force
     robocopy 'D:\handover-final\data\media' 'data\media' /E
     robocopy 'D:\handover-final\data\brand' 'data\brand' /E
     npm ci                                # only needed if package-lock.json changed
     npm run migrate                       # "No migrations to run" is expected
     $env:NEXT_DIST_DIR = '.next-staging'; npm run build; Remove-Item Env:NEXT_DIST_DIR
     powershell -ExecutionPolicy Bypass -File ops\deploy.ps1     # expect "OK: new build is live"
     ```

     `deploy.ps1` works with the service already stopped; it starts it with the new build.
3. **New PC, Administrator:** install the tunnel connector ([5.4](#54-the-tunnel-anitas-salon),
   Option A). The site comes back online as soon as it connects.
4. **Check:**
   - In the Cloudflare dashboard, the tunnel is **Healthy** and lists **only the new PC** as a
     connector.
   - Run the [step 12](#step-12-check-from-the-internet) checks.
   - Run the [new-feature checks](#checks-for-the-december-2026-admin-features) below.
5. **New PC, Administrator:** turn on backups ([step 10b](#step-10b-turn-on-nightly-backups)) and
   monitoring ([step 13](#step-13-turn-on-monitoring)). The healthchecks.io check has reported "down"
   since the old PC stopped. When the new PC's monitor sends its first report, an "up" email follows.
6. **Old PC, later:** cleanup (step 8 below) is optional. Leaving everything there disabled is also
   safe.

   **Never set `CloudflaredAnitas` on the old PC back to Automatic or start it** while the new PC
   serves the site. Cloudflare would split visitors between the two PCs (see 5.4).

#### Checks for the December 2026 admin features

These features were tested on a copy of the database, but never on a running production PC. Check
them once on the new PC:

- [ ] `https://anitasbeautystudio.in/preview` shows **Not found** (by design).
- [ ] The admin dashboard starts with the welcome panel: new bookings, scheduled changes and shortcuts.
  The login page shows the studio logo.
- [ ] Open **Website → Pages → Home**: the page appears beside the editor.
  - Add a word to the heading. Within a few seconds the preview shows it, under the bar "Preview of
    your changes", while the public site still doesn't.
  - Then use **Revert to published** (next to "Status: Changed" at the top) to undo it.
- [ ] **Scheduled publishing.** Its start-to-finish timing has not been confirmed yet.
  - Make a small change to a page, click the arrow next to **Publish → Schedule**, and pick a time
    2–3 minutes ahead.
  - The dashboard lists it under **Scheduled**.
  - Within about a minute of that time, the change is on the public site.
  - Undo it afterwards: edit the word back and **Publish**.
  - If it takes up to 5 minutes, the refresh call isn't working; see `logs\app.err.log` and
    `hooks\revalidate.ts`. The page still updates on its own within 5 minutes.

### The procedure

1. **Before moving day:** set up the new PC completely (steps 2–10) with an earlier package, and test it locally.
   Do **not** start its tunnel yet.
2. **Old PC, Administrator:** stop the website, so no new bookings or edits arrive. Switch off the old
   PC's monitor first, otherwise it restarts the website within 5 minutes:

   ```powershell
   schtasks /Change /TN "Anitas website monitor" /DISABLE
   sc.exe stop AnitasStudioApp
   ```

   Visitors now see a Cloudflare error page for a few minutes.
3. **Old PC:** make the final package. The script copies the database itself, so it works with the service stopped:

   ```powershell
   powershell -ExecutionPolicy Bypass -File E:\anitas-beauty-studio\app\ops\export-handover.ps1 -IncludeSecrets
   ```

4. **Old PC, Administrator:** remove its tunnel connector. **Leave every other service alone.**
   The old PC also runs unrelated services, including another service called `Cloudflared`, which
   belongs to a different website.

   ```powershell
   E:\anitas-beauty-studio\runtime\nssm.exe stop CloudflaredAnitas
   E:\anitas-beauty-studio\runtime\nssm.exe remove CloudflaredAnitas confirm
   ```

5. **New PC, Administrator:** stop its website service, put the final data in place, and start it again:

   ```powershell
   sc.exe stop AnitasStudioApp
   Copy-Item 'D:\handover-final\data\content.db' 'E:\anitas-beauty-studio\app\data\content.db' -Force
   robocopy 'D:\handover-final\data\media' 'E:\anitas-beauty-studio\app\data\media' /E
   robocopy 'D:\handover-final\data\brand' 'E:\anitas-beauty-studio\app\data\brand' /E
   sc.exe start AnitasStudioApp
   ```

6. **New PC:** install the tunnel connector (5.4, Option A).
7. In the Cloudflare dashboard, check that the tunnel is **Healthy** with only the new PC listed, then run the step 12 checks.
8. **Old PC, Administrator**, when everything works: remove the old website services. On the owner's
   laptop these are already stopped and disabled, so this step is optional cleanup. Remove the
   tunnel connector too, if step 4 only stopped it:
   `E:\anitas-beauty-studio\runtime\nssm.exe remove CloudflaredAnitas confirm`.

   ```powershell
   $n = 'E:\anitas-beauty-studio\runtime\nssm.exe'
   & $n stop AnitasStudioApp;      & $n remove AnitasStudioApp confirm
   & $n stop AnitasBeautySalonWeb; & $n remove AnitasBeautySalonWeb confirm   # old static website (standby since 1 Dec 2026)
   & $n stop NetFailoverWatchdog;  & $n remove NetFailoverWatchdog confirm    # only if present
   schtasks /Delete /TN "Anitas nightly backup" /F                             # the old PC's backup task
   schtasks /Delete /TN "Anitas website monitor" /F                            # the old PC's monitor
   ```

   Then install the monitor on the new PC (step 13). The healthchecks.io check is the same one, so its
   alerts simply continue.

   Then delete `C:\ProgramData\cloudflared\anitas-token` on the old PC.

## 7. The admin panel: quick tour

| Admin menu | What is there |
|---|---|
| **Website → Pages** | The 6 pages (home, services, packages, build, cart, contact) and any new ones. Each page is a stack of **sections**: edit, add, remove or drag to reorder, then press **Publish**. **Versions** shows every published version and can restore one. A publish can also be scheduled for a later date and time. The core pages can't be deleted, and their addresses can't be changed |
| **Website → Studio details** | WhatsApp number, phone, address, hours, home-visit fee, free-travel amount, booking time slots, notice hours, header menu, footer, link-preview image |
| **Website → Photos** | Upload JPG, PNG or WebP. Photos are resized to WebP automatically, plus a JPEG copy for link previews. Fill in the description. Photos are sorted into **folders** (Home page, Categories, Makeup packages, Gallery). Use **Browse by folder**, or the Folder field on a photo. Folders only organise the admin; they don't change any link or file |
| **Website → Logo & icons** | The logo for light backgrounds (the header), the logo for dark backgrounds (footer, dark mode), and the **site icon**: a square PNG of at least 512 × 512, from which the browser-tab icon, the phone home-screen icons and the app manifest icons are all made. An empty field uses the original file from `public\assets`. The files are listed under **Website → Logo & icon files** and stored in `data\brand\`. SVG logos are allowed and are served with a sandbox header, so any script inside them can't run |
| **Menu & prices → Categories** | The treatment families. Drag to reorder. A category with no visible services is hidden on the site |
| **Menu & prices → Services** | Every menu row: name, price, second-column price (two-column categories such as Normal/Rica wax), "starting price", photo, hide. Drag to reorder |
| **Menu & prices → Offers & discounts** | Automatic discounts (no coupon codes): services/categories % or ₹ off, whole booking % or ₹ off, combo price, buy-one-get-one. Options: dates, minimum amount, studio/home only, first visit only, offer-strip banner |
| **Inbox → Bookings & messages** | Every booking and contact message from the website. Set the status (New, Confirmed, Completed, Cancelled, Spam) and add private notes. The "booked before" flag marks phone numbers seen earlier |
| **Settings → Admin users** | Owner and sub-admins. Both can edit everything; only an owner can add or remove users |

**Dashboard.** The first admin screen starts with a panel showing:
- the number of new bookings and messages;
- pages with changes that aren't published yet;
- upcoming scheduled publishes;
- shortcuts to the screens used most.

**Live preview.** Opening a page shows the page itself beside the editor, and it updates about a
second after you stop typing. Changes are autosaved as a draft; visitors see them only after
**Publish**. The bar at the top of the preview says whether you're looking at unpublished changes.
The toolbar above the preview switches between phone, tablet and laptop sizes. The **Preview** button
(next to Publish) opens the same preview in a new tab.

Services, categories, offers, Studio details and Logo & icons have the same preview through the
toggle at the top of the edit screen. It points at the page where the change shows. These have no
drafts: their preview updates after **Save**, and Save makes the change live straight away.

**Scheduled publishing.** On a page, click the arrow next to **Publish**, choose **Schedule**, and pick
a date and time (India time). The change goes live within about a minute of that time, as long as the
website is running then. If the PC was off, it goes live a few minutes after the website starts
again. The dashboard lists what is scheduled.

**How discounts combine** (`src/lib/pricing.ts`):
1. Combos and buy-one-get-one are applied first.
2. Each remaining service then gets its single best service or category discount.
3. Finally, the best whole-booking discount applies to what is left.

All amounts are whole rupees. The home-visit travel fee is charged when the total after discounts is
below the "free travel" amount. The browser and the server use the same code, and the server's figure
is the one saved in the inbox.

**Text formatting** in page text fields:
- `**bold**`, `*italic*`, `[link text](/contact)`.
- Live values: `{price:CODE}` (the codes are listed on each service), `{fee}`, `{freeAbove}`,
  `{services}` (number of services), `{categories}`.
- In the home page heading, `*words*` are shown in the accent colour.

## 8. Day-to-day operations

### Services

```powershell
sc.exe query AnitasStudioApp          # or the Services app (services.msc)
sc.exe stop AnitasStudioApp           # the user who ran the installer may do this without admin rights
sc.exe start AnitasStudioApp
```

The tunnel service **CloudflaredAnitas** needs Administrator to stop or start.

### Logs (`E:\anitas-beauty-studio\logs\`)

| File | Contents |
|---|---|
| `app.out.log` | App messages: start-up, new bookings ("New booking AB-123456 …"), 2-step events |
| `app.err.log` | Errors |
| `tunnel.log` | The tunnel connector |
| `monitor.log` | Website monitor: changes of state, repairs, hourly OK |
| `backup.log` | One line per backup: OK or FAILED |
| `install-*.log` | Output of the install scripts |

Files rotate at 10 MB.

### Content changes

Content changes never need a rebuild. Edit in the admin and **Publish**; the site refreshes within a
second. A scheduled publish goes live within about a minute of its time: the website runs scheduled
jobs once a minute and then refreshes the site through `POST /api/refresh-website` (section 9).

If someone changes the database directly, bypassing the admin, the site notices within 5 minutes. Don't
change it directly while the site runs (see Backups below).

### Code changes

```powershell
cd E:\anitas-beauty-studio\app
$env:Path = "E:\anitas-beauty-studio\runtime\node;$env:Path"
npm test                                   # unit tests (price engine, 2-step login)
npx tsc --noEmit                           # type check
$env:NEXT_DIST_DIR = '.next-staging'; npm run build; Remove-Item Env:NEXT_DIST_DIR
powershell -ExecutionPolicy Bypass -File ops\deploy.ps1
```

`deploy.ps1`:
1. stops the service;
2. swaps the new build in, keeping the previous one as `.next-previous`;
3. starts the service and checks that it answers;
4. **rolls back automatically** if the new build doesn't answer.

Downtime is about 10–20 seconds.

To test a build before deploying, run it on another port: start it with
`NODE_ENV=production`, `NEXT_DIST_DIR=.next-staging` and
`node node_modules/next/dist/bin/next start -H 127.0.0.1 -p 8097`, then open `http://localhost:8097`.

### Changing the data model (collections or fields)

1. Edit the files in `src/collections`, `src/globals` or `src/blocks.ts`.
2. Run `npm run migrate:create <short-name>` and commit the new file in `src/migrations`.
3. Run `npm run generate:types`.
4. Build and deploy as above. The service applies pending migrations when it starts.

The database is never changed automatically from the code (`push: false`); only migrations change it.

### Backups and restore

A complete backup is **`content.db` + `data\media\` + `data\brand\` + `.env`**.

**Automatic nightly backup.** The scheduled task **"Anitas nightly backup"** runs `ops\backup.ps1`
every day at 02:30. It runs as the Windows user who installed it, even when nobody is signed in, and
catches up after the PC was off. Each run:

| Copies | To | Kept |
|---|---|---|
| The database, a consistent copy made while the site runs, then integrity-checked | `E:\Backups\anitas-beauty-studio\nightly\<date>_<time>\content.db`, with `check.json` holding the row counts | Last 30 |
| The photos. The store only grows, so any older database copy can be restored with it | `E:\Backups\anitas-beauty-studio\nightly\media\` | All |
| The logo and icon files, the same way | `E:\Backups\anitas-beauty-studio\nightly\brand\` | All |
| `.env`, when it changes | `E:\Backups\anitas-beauty-studio\nightly\secrets\.env` | Latest |
| **Off the PC:** a zip of the database, current photos and logo/icon files, **without** `.env` | `OneDrive\Backups\anitas-beauty-studio\anitas-backup-<date>_<time>.zip` | Last 14 |

The off-PC copy matters because C:, D: and E: may all be partitions of one physical disk.

**Checking the backups:**
- Each run adds one line to `E:\anitas-beauty-studio\logs\backup.log`, starting with **OK** or **FAILED**.
- A failed run also leaves `E:\Backups\anitas-beauty-studio\LAST-BACKUP-FAILED.txt`. The next successful run removes it.
- To back up now: `powershell -ExecutionPolicy Bypass -File E:\anitas-beauty-studio\app\ops\backup.ps1`.

**Installing the task on a new PC** **(Administrator, once)**, after step 8. It needs OneDrive signed
in for the off-PC copy:

```powershell
powershell -ExecutionPolicy Bypass -File E:\anitas-beauty-studio\app\ops\install-backup-task.ps1
```

**Keep a copy of `.env` somewhere safe outside the PC**, such as a password manager. It is deliberately
not in the OneDrive zip.

**Other copies:**
- **Database only** (about a second, safe while running): `ops\db-snapshot.ps1` writes
  `E:\Backups\anitas-beauty-studio\snapshots\content-<date>_<time>.db`.
- **Everything, including the code:** `ops\export-handover.ps1`. Add `-IncludeSecrets` to include `.env`.

**Restoring:**
1. `sc.exe stop AnitasStudioApp`.
2. Rename the current `data\content.db`, for example to `content.db.bad`.
3. Copy the chosen backup's `content.db` to `data\content.db`.
4. Copy the photos to `data\media\` and the logo/icon files to `data\brand\`:
   - from E:, use `nightly\media\` and `nightly\brand\`;
   - from a OneDrive zip, unzip it and use its `media` and `brand` folders.
5. Only if `.env` was lost, copy `nightly\secrets\.env` to `app\.env`.
6. `sc.exe start AnitasStudioApp`.

To check a database copy before restoring it, run this in the app folder:
`E:\anitas-beauty-studio\runtime\node\node.exe ops\db-check.cjs <file.db>`. It prints `"integrity":"ok"` and the row counts.

**Viewing the database:** open a **snapshot** in *DB Browser for SQLite*
(`winget install -e --id DBBrowserForSQLite.DBBrowserForSQLite`).
- Don't open the live `data\content.db` while the site runs. A viewer can lock it, and while it's
  locked, bookings and admin saves fail.
- Direct edits skip validation, version history and the instant site refresh. Make changes in the admin.

### Monitoring and alerts

**On the PC.** The scheduled task **"Anitas website monitor"** runs `ops\monitor.ps1` every 5 minutes
as SYSTEM. It checks:
- that the website and tunnel services are running;
- that the website answers on the PC;
- that the public site and the admin login answer through Cloudflare, the way visitors reach them;
- that the last backup succeeded within 26 hours;
- that C: and E: have at least 2 GB free.

It also repairs simple problems itself:
- starts a stopped service;
- restarts the website if it has stopped answering on two checks in a row, at most once every 15 minutes.

Every change of state, every repair and an hourly OK line go to `E:\anitas-beauty-studio\logs\monitor.log`.

**Alerts: healthchecks.io.** After each run the monitor reports to a free healthchecks.io check, using
the ping URL in `.env` under `HEALTHCHECK_URL`:
- **All fine:** an ordinary report.
- **Problem found:** a "fail" report listing the problems. healthchecks.io emails at once.
- **No report for 15 minutes** (the check runs every 5 minutes, with 10 minutes' grace): the PC is
  off, asleep or offline, or the power is out. healthchecks.io emails then too, which a script on the
  PC itself could never do.
- When things recover, it sends an "up" email.

Alerts go to the email address of the healthchecks.io account. Under **Integrations** you can add
more channels, such as more email addresses or Telegram.

**Setting up the healthchecks.io check** (once; free account at <https://healthchecks.io>):
1. Sign up and confirm the email.
2. **Add Check**, then name it "Anita's website".
3. **Change Schedule…**: Simple, **Period 5 minutes**, **Grace Time 10 minutes**, then **Save**.
4. Copy the check's ping URL (`https://hc-ping.com/…`).
5. **(Administrator)** `powershell -ExecutionPolicy Bypass -File E:\anitas-beauty-studio\app\ops\install-monitor-task.ps1 -PingUrl https://hc-ping.com/…`
   The installer saves the URL in `.env`, creates the task, runs one check, and prints the result.

**Maintenance.** Before stopping the website on purpose, create the file
`E:\anitas-beauty-studio\logs\maintenance.flag`, and delete it afterwards. While it exists (for at most
2 hours) the monitor doesn't restart anything and reports "maintenance". `ops\deploy.ps1` does this
automatically. For a longer stop, disable the task instead:
`schtasks /Change /TN "Anitas website monitor" /DISABLE`, and later `/ENABLE`.

**Run a check by hand:** `powershell -ExecutionPolicy Bypass -File E:\anitas-beauty-studio\app\ops\monitor.ps1`.
Add `-NoRepair` to only check, without repairing.

### Undoing a bad code deploy by hand

1. `sc.exe stop AnitasStudioApp`.
2. Rename `.next` to `.next-bad` and `.next-previous` to `.next`.
3. `sc.exe start AnitasStudioApp`.

## 9. Security model

- **Nothing on the PC is reachable from the internet directly.** The app listens on 127.0.0.1 only, and
  Cloudflare reaches it through the outbound tunnel. No router ports or firewall rules are needed.
- **Hostname rules** in `src/proxy.ts`:
  - On public hostnames, `/admin`, `/two-step`, `/preview` and the API return 404. Only photos,
    logo/icon files and the two form endpoints are allowed.
  - The admin and API answer only on the admin hostname, when the request came through Cloudflare (it
    carries Cloudflare's `cf-connecting-ip` header), or for requests from the PC itself.
- **Preview** (`/preview`) shows unpublished drafts, so it only answers signed-in admin users. From the
  internet it also needs the 2-step code, like the rest of the admin.
- **`POST /api/refresh-website`** (used by scheduled publishing) only answers requests from the PC
  itself that carry a key derived from `PAYLOAD_SECRET`. Everything else gets 404.
- **2-step login** for every admin request from the internet:
  - After the password, the code page issues a cookie tied to that login session, valid for 12 hours.
  - Without it, admin pages redirect to the code page and API calls get 401.
  - Phone-code secrets are stored encrypted. Codes can't be reused. 5 wrong codes lock the account for 15 minutes.
  - Setup and reset only work on the PC.
  - Signing out ends the session on the server too.
- **Passwords:** 5 wrong attempts lock an account for 15 minutes; on top of that, Cloudflare rate-limits the login path.
- **Bookings and messages:** every field is validated on the server, and prices are recalculated from the
  database. Each connection may send at most 6 bookings and 5 messages per 10 minutes. A hidden spam-trap
  field catches bots. Visitors' IP addresses are stored only as an anonymous hash.
- **Uploads:** images only (JPG, PNG, WebP, AVIF), 15 MB maximum, no SVG.
- **The service account** `NT SERVICE\AnitasStudioApp` may only change the app folder and logs.
- **Secrets:**
  - `.env` (`PAYLOAD_SECRET`) and the tunnel token (`C:\ProgramData\cloudflared\anitas-token`).
  - Neither is in git. Never commit, email or paste them into chats.
  - If the tunnel token leaks, create a new tunnel (5.7) or rotate its token in the dashboard, then delete the old one.
- **Personal data:** the database holds customers' names, phone numbers and addresses. Keep backups and
  snapshots private, and delete old ones you no longer need.

## 10. Troubleshooting

| Symptom | Likely cause and fix |
|---|---|
| healthchecks.io email: check is **down** with problems listed | The email (and `logs\monitor.log`) names the failing check: service stopped, website not answering, public site or admin unreachable, backup old or failed, low disk. The monitor has usually already tried a repair; fix the rest using the rows below |
| healthchecks.io email: check is **down** with no reports | The PC stopped reporting: it is off, asleep or offline, or the power is out. Turn it on, or reconnect it. Both services start by themselves, and an "up" email follows within about 5 minutes |
| Cloudflare **502 Bad Gateway** | The route uses `https://` instead of `http://` (5.4), or the AnitasStudioApp service is stopped (`sc.exe query AnitasStudioApp`; see `logs\app.err.log`) |
| Cloudflare **1033** or another tunnel error page | The connector isn't running or can't reach Cloudflare. Check the CloudflaredAnitas service and `logs\tunnel.log`, and that the PC is online and awake. If the PC has two internet connections, see `ops\optional\` |
| Site works on mobile data but not on the studio Wi-Fi | The router's DNS has cached an old answer. Wait up to an hour, or restart the router |
| Admin edit doesn't show on the site | It was saved as a **draft** (autosave). Press **Publish**. Also check you're viewing the right address |
| Live preview panel says "Not found" or stays blank | The admin login has expired. Reload the admin page and sign in again (from outside, with the 6-digit code too) |
| A scheduled publish didn't go live | The website must be running at that time; it catches up within a minute of starting. Check the dashboard's **Scheduled** list, the page's **Versions**, and `logs\app.err.log` |
| `anitasbeautystudio.in/admin` says Not found | By design. Use `https://admin.anitasbeautystudio.in/admin`, or `http://localhost:8096/admin` on the PC |
| 6-digit code always "not right" | The phone's clock is off: turn on automatic time on the phone and the PC. Also check you're using the "Anita's admin" entry in the app |
| "Too many wrong codes" | Wait 15 minutes, or reset 2-step login on the PC (`/two-step/setup`) |
| "2-step login isn't set up" | Set it up on the PC: `http://localhost:8096/two-step/setup` (step 9) |
| Phone lost or replaced | On the PC, an owner opens `/two-step/setup` and clicks **Reset** for that user. Then set it up again on the new phone |
| Forgotten password, or account locked after wrong passwords | No email service is configured, so the admin's "Forgot password" email can't be delivered. On the PC, in the app folder with the runtime on the PATH, run `$env:EMAIL='user@example.com'; $env:NEW_PASSWORD='a long new password'; npm run payload -- run src/scripts/reset-password.ts`, then `Remove-Item Env:EMAIL, Env:NEW_PASSWORD`. This sets the new password and clears the lockout. A lockout also clears by itself after 15 minutes |
| Service won't start | Read `logs\app.err.log`. Check the port is free with `netstat -ano | findstr :8096`. Re-run the installer, or try it with `-RunAsSystem` |
| `npm` or the build complains about the Node version | Run `$env:Path = "E:\anitas-beauty-studio\runtime\node;$env:Path"` in that PowerShell window first |
| Bookings or saves fail with "database is locked" | A database viewer has the live `content.db` open. Close it; use snapshots instead |
| Old WhatsApp link previews still showing | WhatsApp caches previews per link. New shares pick up the change, or share the link with `?v=2` added |
| `ops\deploy.ps1` (or another script in `ops\`) disappears after it runs | Security software that judges scripts by what they do (on the original PC, **360 Total Security**) quarantines scripts that stop services and rename folders. Add `E:\anitas-beauty-studio` to that software's trusted/excluded folders, then restore the file with `git -C E:\anitas-beauty-studio\app checkout -- ops/deploy.ps1` |
| PowerShell says scripts are disabled | Start scripts with `powershell -ExecutionPolicy Bypass -File …`, as shown in this guide |

## 11. Reference

**Software versions** (pinned in `package-lock.json`):

| Package | Version |
|---|---|
| Payload CMS | 3.94.2 (`payload`, `@payloadcms/next`, `@payloadcms/ui`, `@payloadcms/db-sqlite`) |
| Next.js | 16.4.6 |
| React | 19.2.9 |
| sharp | 0.35.4 |
| otpauth | 9.6 |
| qrcode | 1.5 |
| Node.js | 24.23.0 (portable, in `runtime\node`) |
| NSSM | 2.24-101 |

**Windows services:**

| Service | Runs | Account | Notes |
|---|---|---|---|
| `AnitasStudioApp` | `node next start -H 127.0.0.1 -p 8096` in `app\` | `NT SERVICE\AnitasStudioApp` | Auto start; restarts on crash |
| `CloudflaredAnitas` | `cloudflared tunnel run --token-file …` | LocalSystem | Starts after AnitasStudioApp |
| `NetFailoverWatchdog` | `ops\optional\net-failover.ps1` | LocalSystem | Optional; only for PCs with both wired and Wi-Fi internet |

**Scripts (`app\ops\`):**

| Script | Purpose | Admin needed |
|---|---|---|
| `install-app-service.ps1` | Install or reinstall the website service | Yes |
| `install-tunnel.ps1` | Install or reinstall the tunnel connector | Yes |
| `deploy.ps1` | Put a new build live, with automatic rollback | No, after the installer has run once |
| `backup.ps1` | Nightly backup: database, photos, `.env`, plus a OneDrive zip (see section 8) | No |
| `install-backup-task.ps1` | Schedule `backup.ps1` daily at 02:30 | Yes, once |
| `monitor.ps1` | Health checks, simple repairs, and the report to healthchecks.io | No; the task runs it as SYSTEM |
| `install-monitor-task.ps1` | Run `monitor.ps1` every 5 minutes. `-PingUrl` sets the alert URL | Yes, once |
| `db-snapshot.ps1` | Consistent copy of the database | No |
| `db-check.cjs` | Integrity check and row counts of a database copy | No |
| `export-handover.ps1` | Package code, database, photos and, optionally, `.env` | No |
| `optional\install-net-failover.ps1` | Network failover watchdog | Yes |

**npm commands** (in `app\`, with the runtime on the PATH):

| Command | Purpose |
|---|---|
| `npm run build` | Production build |
| `npm start` | Run on 127.0.0.1:8096 |
| `npm run dev` | Development server on 8097. It uses the same database, so be careful |
| `npm test` | Unit tests |
| `npm run migrate` | Apply schema migrations |
| `npm run migrate:create <name>` | New migration |
| `npm run generate:types` | Regenerate `src/payload-types.ts` |
| `npm run generate:importmap` | Regenerate the admin import map |

**End-to-end check of the remote admin login** (26 checks; creates and deletes a temporary user):

```powershell
$env:TEST_BASE = 'http://127.0.0.1:8097'      # a running staging build
npm run payload -- run src/seed/test-two-step.ts
```

**Where things are in the code (`app\src\`):**

| Path | Contents |
|---|---|
| `payload.config.ts` | Payload configuration: database, collections, CSRF, scheduled jobs |
| `collections\` | Pages, Categories, Services, Offers, Bookings (inbox), Media (photos, with folders), BrandFiles (logo and icon files), Users |
| `globals\Settings.ts`, `globals\Branding.ts` | Studio details; Logo & icons |
| `blocks.ts`, `fields.ts` | Page section types and shared admin fields |
| `components\RenderBlocks.tsx` | Draws every section on the website (same HTML and classes as the original static site) |
| `components\Checkout.tsx`, `Builder.tsx`, `QuickPicks.tsx`, `ContactBlock.tsx` | Cart, build-your-own, quick picks, contact form |
| `app\(frontend)\` | Public pages, `site.css` (the site's stylesheet), `extra.css` |
| `app\(frontend)\preview\` | The admin's live preview of a page (drafts included; signed-in users only) |
| `app\(payload)\` | Admin panel and REST API (generated by Payload; don't edit by hand, except `custom.scss`: the admin's own styles) |
| `components\admin\` | Admin dashboard panel (`Welcome.tsx`), and the studio logo and icon in the admin (`Graphics.tsx`) |
| `components\Chrome.tsx`, `LivePreviewListener.tsx` | Header and footer around a page; the preview's link to the editor |
| `lib\preview.ts` | Which page the live preview shows for each kind of content |
| `app\(auth)\two-step\` | 2-step login pages |
| `lib\menu.ts` | Builds the bookable price lines. Line IDs look like `wax-full-legs-rica`; carts and `{price:…}` use them |
| `lib\pricing.ts` | Price and discount engine |
| `lib\twoStep.ts` | 2-step login helpers |
| `lib\format.tsx` | Text formatting and live values |
| `endpoints\inbox.ts` | `POST /api/bookings/submit` and `/message` |
| `proxy.ts` | Hostname and 2-step access rules |
| `hooks\revalidate.ts` | Refreshes the public site after admin changes and scheduled publishes (`/api/refresh-website`) |
| `migrations\` | Database schema history |
| `seed\` | One-time import from the original static site (`seed.ts`, `verify.ts`), and the 2-step end-to-end test |
| `scripts\reset-password.ts` | Set a new admin password and clear a lockout (section 10) |
| `scripts\setup-brand-and-folders.ts` | One-time setup, already done on 1 Dec 2026: put the original logo and icon into Logo & icons, and file the photos into folders. Safe to re-run |

## 12. Decisions and history

- **Nov 2026:** a static HTML website was served from the owner's laptop through a Cloudflare tunnel.
  It was replaced on **1 Dec 2026** by this app.
  - All content, prices and photos were imported, and the 103 prices were checked line by line.
  - Screenshots matched the old pages pixel for pixel.
  - The old site stayed running on port 8095 as a standby until the move (section 6, step 8).
- **Payload + Next.js + SQLite** was chosen for a ready-made admin with drafts, versions, scheduled
  publishing, image handling and live preview, and for a database that is a single file. It is easy to
  back up and to move, and separate from any other database on the PC.
- **No Cloudflare Access**, because it needs a card on file. Instead the app has its own 2-step login,
  plus Cloudflare's free firewall and rate-limit rules.
- **Owner's choices:**
  - Logins: the owner plus at most one staff sub-admin, who can also edit everything.
  - Discounts: every kind except coupon codes. The "FIRSTGLOW" first-visit offer is plain text in the
    offer strip, not an automatic discount.
  - Bookings are kept in an inbox as well as sent on WhatsApp.
  - The theme is the original pink/mulberry with champagne accents. The logo stays pink.
- **Old links** such as `/services.html` redirect permanently to the new addresses. Carts saved by the
  old site (browser storage key `anita_cart_v2`) carry over.
- **Backups:** automatic nightly backups to E: and OneDrive since 1 Dec 2026 (section 8).
- **Monitoring:** a 5-minute watchdog with simple self-repair, and email alerts through healthchecks.io, since 1 Dec 2026 (section 8).
- **Admin polish (Dec 2026):**
  - live preview beside the editor;
  - the scheduled-publishing site refresh;
  - the dashboard panel;
  - the studio logo in the admin;
  - the dead "Forgot password?" link hidden.
- **Still to do:** real photos of the studio, to replace the stock photos.
