# VibeMatch controlled beta runbook

Do not deploy from the review branch. Use a staging API and separate staging
database, with synthetic users. Get explicit approval before merging or deploying.
Do not let a preview deploy link to the live SQLite disk, mailbox credentials,
Supabase project, or public audience.

## Backend and storage

1. Run both projects with Node.js 22.13 or later (the backend uses `node:sqlite`).
2. Provision a persistent volume and set `VIBEMATCH_DB_PATH` to the absolute
   database file on it, for example `/var/data/vibematch.db`. Profile photos live
   in the same SQLite store. Initially use one API instance; SQLite, in-process
   email throttles and Socket.IO state are not a multi-instance design.
3. Before an upgrade, use the SQLite backup API/CLI or a quiesced volume snapshot.
   Verify a test restore. Do not copy only the live main database file while WAL
   writes are running. Preserve the old database, including block and chat history.
4. Set a stable random `JWT_SECRET` (at least 32 bytes), production mail
   credentials, and exact HTTPS frontend origins in `CLIENT_ORIGIN`. Set
   `NODE_ENV=production` on the API. Keep keys only in backend or CI settings.
5. From `server/`: `npm ci`, `npm run build`, then `npm start`. SQLite applies
   backward-compatible schema additions at startup. Previously self-asserted
   verified flags are invalidated intentionally; accounts and content remain.
   Server reads and writes use SQLite. The optional Supabase mirror is not a
   failover database. Do not apply the checked-in PostgreSQL migrations directly
   to production until reviewed in a staging project with an audited access policy.
6. Serve both web and API behind HTTPS and pass Socket.IO upgrades through on
   the same API origin. Do not cache authenticated photo or API responses at the
   proxy. Set a request body limit that allows the documented upload size, and
   use a backup, rollback, and access logging plan that excludes tokens and content.

See [client/RELEASE.md](../client/RELEASE.md) for separate development, preview,
and production variables, web export, EAS and local Gradle APK build commands.
After deploying only to approved staging, validate auth, uploads, two-device
chat, user controls and WebSocket reconnection; then install the staged APK
on at least one real Android device and repeat with dedicated QA users.

## Verification and controls

- Identity verification is unavailable until an approved real liveness and face
  verification provider is integrated, with an informed opt-in, retention and
  deletion policy, and signed server-verified results. No biometric data is
  collected by this version.
- Sign-in uses email OTP on web and mobile. SMS OTP is not offered and no SMS
  provider is needed. Old SMS endpoints return HTTP 410 so older clients fail
  clearly. Existing account data and phone fields are preserved. Legacy accounts
  without an email address still require a verified support-led recovery path;
  the app does not automatically link or merge those accounts.
- Two-step verification is not offered.
- The web app uses bearer tokens and has no cross-site cookie auth. Before broad
  rollout, consider a short-lived access/session design, external rate limits
  for OTP, and security headers/CSP at the reverse proxy.

## Existing hosting dashboards

Verify the repository, service role, branch and database volume in the dashboard
before saving settings. A build can succeed while targeting the wrong service.
Never create a replacement production database just to make a deployment pass.

| Service | Root directory | Build command | Start or publish |
| --- | --- | --- | --- |
| Render Node API | `server` | `npm ci --include=dev && npm run build` | `npm start`, health path `/api/health` |
| Expo static web | `client` | `npm ci --include=dev && npm run validate:release && npm run build:web` | publish `dist` with an SPA fallback |

Use a supported Node 22 runtime (22.13 or later), or Node 24. If Render's
dashboard has `NODE_VERSION` set, it takes precedence over the package's
Node version range. On the web host set `EXPO_PUBLIC_API_URL` **before**
building. In GitHub Actions set the same variable for the **preview**
environment, pointing only to the approved staging API. Set the exact web
origin on the backend with `CLIENT_ORIGIN`. Do not copy private backend
variables to the web host or the Android build.

After changing backend environment variables, restart the backend process.
A health response only proves that the HTTP process is answering. Verify the
deployed commit and use a dedicated staging account to verify OTP delivery,
sign-in and chat before considering the environment ready.


## Local Gmail OTP troubleshooting

Set `EMAIL_USER` and `EMAIL_PASS` together in the backend's ignored
`server/.env`, then start the backend from `server`. A value explicitly set
in the launching shell or a higher-priority `.env.local` takes precedence.
Use a Gmail app password, not your account password. Do not share it or put it
in any `EXPO_PUBLIC_*` variable. Restart the backend after saving the file
(Ctrl+C, then `npm run dev`); the running process does not reload SMTP settings.
A 535 after restart means Gmail rejected authentication; check the account
and app password. Startup SMTP verification tests authentication only, not
receipt in an inbox.
