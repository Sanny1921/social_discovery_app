# VibeMatch

VibeMatch is a hyperlocal social discovery and dating app for adults. It is a monorepo with an Expo client (Android, iOS and web) and a TypeScript Express API that keeps its data in SQLite.

People sign in with a one-time code sent to their email, complete an onboarding flow (profile, intent, interests, location, photos), then discover nearby people inside a mutual radius, start an instant "Talk Now" conversation on a topic, and continue in a real-time one-to-one chat. Blocking, reporting, meetup proposals, push notifications and public legal pages round it out.

> Status: controlled beta. Face verification is not available in this version and no biometric data is collected. Phone/SMS sign-in and two-step verification are not offered; those endpoints return `410 Gone`. See [docs/BETA-RUNBOOK.md](docs/BETA-RUNBOOK.md) before deploying.

## Features

- **Email OTP sign-in.** A 6-digit code is emailed through Nodemailer/Gmail SMTP, hashed at rest, and exchanged for a JWT bearer token. Send limits are enforced per email, per IP and per cooldown window, and verification attempts are capped (`server/src/routes/auth.routes.ts`).
- **Guided onboarding.** Profile details, connection intent, interests, location (GPS or manual entry) and photos, with server-side progress tracking. Discovery, matches, Talk Now, social and report routes are gated behind completed onboarding (`server/src/services/onboarding.service.ts`).
- **Nearby discovery.** `GET /api/users/discovery` returns adults within the smaller of both users' radius, sorted by distance, filterable by intent and by Talk Now mood. Distance is shown as a coarse label rather than exact coordinates, and stale locations are excluded (`server/src/routes/users.routes.ts`, `server/src/services/geo.ts`).
- **Talk Now.** `POST /api/talk-now/join` queues the user on a topic, pairs them with the nearest compatible waiting user, creates the match and notifies both sides over Socket.IO and push (`server/src/routes/talkNow.routes.ts`).
- **Real-time chat.** Socket.IO on the same origin as the API: clients join a room, send messages and acknowledge receipt, and the server pushes new messages, delivery receipts, meetup proposals and Talk Now matches. Messages are persisted in SQLite (`server/src/socket/index.ts`).
- **Matches and safety.** List matches, read history, end a match, block/unblock a user, and propose or answer a meetup (`server/src/routes/matches.routes.ts`).
- **Social feed.** Feed, posts, likes and stories (`server/src/routes/social.routes.ts`).
- **Profile and photos.** Read/update profile, discovery preferences, location, interests and intent; upload profile photos as multipart, normalised with `sharp` and served only to signed-in users (`server/src/routes/profile.routes.ts`, `server/src/routes/profilePhotos.routes.ts`).
- **Reports and notifications.** Report reasons plus report creation, and Expo push token registration with per-category switches (`server/src/routes/reports.routes.ts`, `server/src/routes/notifications.routes.ts`, `server/src/services/push.service.ts`).
- **Public pages.** Terms, privacy policy and a self-service account-deletion form that must stay reachable without a session (`server/src/routes/public.routes.ts`).
- **Demo mode.** A development build with `EXPO_PUBLIC_DEMO_MODE=true` runs the app on bundled fake data with no backend calls (`client/src/config/demo.ts`).

## Tech stack

**Client** (`client/`)

- Expo SDK 57, React Native 0.86, React 19.2
- `expo-router` file-based routing, with typed routes
- `react-native-web` for the browser build
- `socket.io-client` for chat
- Expo modules: camera, location, image picker, notifications, secure store, image, splash screen, glass effect
- Firebase JS SDK (initialised only when `EXPO_PUBLIC_FIREBASE_*` values are present)
- `lucide-react-native` icons, ESLint via `eslint-config-expo`

**Server** (`server/`)

- Node.js 22.13+ or 24, Express 5, TypeScript
- `node:sqlite` (`DatabaseSync`) as the primary store, WAL mode
- `socket.io` for realtime
- `jsonwebtoken` (HS256 bearer tokens) and `bcryptjs`
- `multer` + `sharp` for photo upload and normalisation
- `nodemailer` for OTP email
- `@supabase/supabase-js` for an optional Supabase mirror and optional Supabase email OTP

**Tooling**: Node's built-in test runner (`node --test`) for both packages, GitHub Actions for Android APK builds.

## Repository layout

```
.
├── client/                     Expo app
│   ├── src/app/                expo-router routes (screens)
│   │   ├── intro/              welcome slides
│   │   ├── onboarding/         email, intent, interests, location, photos, profile, verification
│   │   ├── chats/              conversation list and chat room
│   │   ├── legal/              terms and privacy screens
│   │   └── index, explore, match, talk-now, profile, settings, splash, login
│   ├── src/components/         shared UI (buttons, pills, nav bar, verified badge, report sheet, …)
│   ├── src/services/           API clients: auth, chat, matching, profile photos, reports, socket, …
│   ├── src/config/             API/socket endpoint resolution, demo mode
│   ├── src/context/            onboarding state
│   ├── src/data/               mock and demo data
│   ├── scripts/verify-config.cjs   release configuration validator
│   ├── test/endpoint.test.cjs      endpoint resolution tests
│   ├── tests/                      extra client tests (not wired into npm scripts)
│   ├── app.json, eas.json, app.config.js, metro.config.js
│   └── RELEASE.md              build, environment and release notes
├── server/                     Express API
│   ├── src/index.ts            app wiring, middleware, route mounting
│   ├── src/routes/             auth, profile, profilePhotos, catalog, users, talkNow, matches, social, reports, notifications, public
│   ├── src/services/           eligibility, email, geo, intents, onboarding, push
│   ├── src/db/                 sqlite schema, data store, Supabase client, verification migration
│   ├── src/socket/             Socket.IO server and events
│   ├── src/middleware/auth.ts  JWT verification for HTTP and sockets
│   ├── supabase/migrations/    PostgreSQL migrations for the optional Supabase mirror
│   ├── test/                   node:test suites (run by `npm test`)
│   ├── tests/                  extra suite (not wired into npm scripts)
│   └── data/vibematch.db       default local SQLite database
├── docs/BETA-RUNBOOK.md        staging, storage, hosting and verification notes
├── prd.md                      backend product requirements document
└── package.json                root scripts that drive both packages
```

## Getting started

### Prerequisites

- Node.js 22.13 or newer in the 22.x line, or 24.x (the API uses `node:sqlite`)
- npm
- For email OTP locally: a Gmail account with an app password (normal account passwords are rejected)

### 1. Install

```bash
git clone https://github.com/thegkc77-afk/social_discovery_app.git
cd social_discovery_app

npm --prefix server install
npm --prefix client install
```

### 2. Configure the API

```bash
cd server
cp .env.example .env
```

Fill in at least `JWT_SECRET` and, to receive login codes, `EMAIL_USER` / `EMAIL_PASS` (a Gmail app password). The API reads `server/.env.local`, then `server/.env`, then the same names from the working directory, and values already exported in your shell win over the files.

### 3. Run the API

```bash
cd server
npm run dev          # tsx watch src/index.ts
```

The API listens on `http://localhost:5000`. Health check: `GET http://localhost:5000/api/health` returns `{ "status": "ok", "database": "sqlite", ... }`. The SQLite file is created automatically at `server/data/vibematch.db` (or at `VIBEMATCH_DB_PATH`), with schema additions applied on startup.

Production style: `npm run build && npm start` (runs `node dist/index.js`).

### 4. Run the client

```bash
cd client
npm run web          # browser build on http://localhost:8081
# or
npm start            # Expo dev server: Android, iOS or web
```

`EXPO_PUBLIC_API_URL` is optional in development: when it is unset the client derives `http://<metro-host>:5000/api` and uses the same origin for Socket.IO. Set it explicitly for an Android emulator (`http://10.0.2.2:5000/api`) or a physical device (your machine's LAN address). A Metro tunnel does not proxy the API.

### Root scripts

Run from the repository root:

| Script | Does |
| --- | --- |
| `npm run dev:server` | `npm --prefix server run dev` |
| `npm run start:server` | `cd server && npm start` |
| `npm run start:client` | `npm --prefix client start` |
| `npm run start:web` | `npm --prefix client run web` |
| `npm run build:server` | `cd server && npm run build` |
| `npm run build:web` | `npm --prefix client run build:web` |
| `npm test` | client endpoint tests, then the server test suite |

## Environment variables

### Server (`server/.env`)

| Variable | Required | Purpose |
| --- | --- | --- |
| `PORT` | no | API port, default `5000` |
| `JWT_SECRET` | production | HS256 signing key. At least 32 bytes in production or the server refuses to start; in development a random per-process key is generated, so sessions end on restart |
| `CLIENT_ORIGIN` | production | Comma-separated exact browser origins allowed by CORS and Socket.IO, e.g. `https://app.example.com`. Defaults to `http://localhost:8081,http://127.0.0.1:8081` outside production |
| `EMAIL_USER` / `EMAIL_PASS` | for OTP email | Gmail SMTP account and 16-character app password |
| `SMTP_HOST` / `SMTP_PORT` | no | SMTP overrides, default `smtp.gmail.com:465` |
| `SMTP_USER` / `SMTP_PASS` | no | SMTP credentials, used when `EMAIL_USER` / `EMAIL_PASS` are unset |
| `SMTP_FROM` | no | From header for OTP mail |
| `OTP_EXPIRY_MINUTES` | no | Code lifetime, default `5` |
| `VIBEMATCH_DB_PATH` | no | Absolute path of the SQLite file, e.g. `/var/data/vibematch.db` on a mounted volume |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` | no | Enable the optional Supabase mirror / Supabase email OTP |
| `RESEND_API_KEY` | no | Read by the server config for an alternative mail provider |

### Client (`client/.env`, `.env.local`, or EAS environment values)

| Variable | Required | Purpose |
| --- | --- | --- |
| `EXPO_PUBLIC_API_URL` | production | Public HTTPS API base, with or without `/api`. Socket.IO uses the same origin. Public build configuration, never a secret |
| `EXPO_PUBLIC_FIREBASE_API_KEY` and the other `EXPO_PUBLIC_FIREBASE_*` values | no | Firebase web config; the client only initialises Firebase when these are real values |
| `EXPO_PUBLIC_DEMO_MODE` | no | `true` in a development build runs the app on bundled demo data with no API calls |

Anything secret (database URLs, JWT keys, service-role keys, mail passwords) belongs only in the server environment. Never prefix a secret with `EXPO_PUBLIC_`.

## API overview

All responses are JSON shaped as `{ success, data | message, ... }`. Except where noted, routes require `Authorization: Bearer <token>`.

| Method | Path | Notes |
| --- | --- | --- |
| `GET` | `/api/health` | Public. Liveness plus the active database |
| `POST` | `/api/auth/send-email-otp`, `/api/auth/email/send` | Public. Send a login code |
| `POST` | `/api/auth/verify-email-otp`, `/api/auth/email/verify` | Public. Exchange the code for a token, creating the account on first use |
| `GET` | `/api/auth/me` | Current user, terms state and onboarding progress |
| `GET` | `/api/auth/2fa/status` | Always reports two-factor as unavailable |
| `GET` | `/api/interests`, `/api/intents` | Public catalogues used by onboarding |
| `GET`/`PUT` | `/api/profile` | Read or update the signed-in profile |
| `GET`/`PUT` | `/api/profile/preferences` | Discovery preferences |
| `PUT`/`DELETE` | `/api/profile/location` | Set or clear the location used for discovery |
| `PUT` | `/api/profile/interests`, `/api/profile/intent` | Onboarding selections |
| `PUT` | `/api/profile/photos` | Multipart photo upload (normalised server-side) |
| `GET` | `/api/profile/photos/:id/content` | Photo bytes, signed-in users only |
| `POST` | `/api/profile/verify` | Returns `503 VERIFICATION_UNAVAILABLE`; no biometrics are accepted |
| `GET` | `/api/profile/verification-status` | Reports verification as unavailable |
| `GET` | `/api/profile/completion`, `POST /api/profile/onboarding/complete` | Onboarding progress and completion |
| `DELETE` | `/api/profile/account` | Delete the account; body must contain `confirm: "DELETE"` |
| `GET` | `/api/users/discovery` | Nearby people; `intent`, `mood`, `limit` (max 100) |
| `POST`/`DELETE`/`GET` | `/api/talk-now/join`, `/leave`, `/status` | Talk Now queue |
| `GET` | `/api/matches` | Matches for the signed-in user |
| `GET` | `/api/matches/:id/messages` | Chat history |
| `PATCH` | `/api/matches/:id/end` | End a match |
| `POST` | `/api/matches/:id/block` | Block from a match |
| `GET`/`PUT`/`DELETE` | `/api/matches/blocked-users[/:userId]` | Block list |
| `POST`/`PATCH` | `/api/matches/:id/invite[/:proposalId]` | Propose and answer a meetup |
| `GET` | `/api/social/feed`, `/api/social/stories` | Feed and stories |
| `POST` | `/api/social/posts`, `/api/social/posts/:id/like` | Create a post, like one |
| `GET` | `/api/reports/reasons` | Report reasons |
| `POST` | `/api/reports` | File a report |
| `POST`/`DELETE` | `/api/notifications/token` | Register or remove an Expo push token |
| `GET`/`PUT` | `/api/notifications/prefs` | Per-category push switches |
| `GET` | `/legal/terms`, `/legal/privacy` | Public HTML pages |
| `GET`/`POST` | `/delete-account`, `/delete-account/confirm` | Public account-deletion form and confirmation link |

## Realtime events

Socket.IO runs on the API server and authenticates with the same JWT (`socket.handshake.auth.token`). Events used by the client:

| Direction | Event | Purpose |
| --- | --- | --- |
| client → server | `chat:join` | Join a conversation room |
| client → server | `chat:send_message` | Persist and fan out a message (acknowledged) |
| client → server | `chat:received` | Mark messages as delivered or read |
| server → client | `chat:receive_message` | A new message in one of the user's chats |
| server → client | `chat:delivered` | Delivery receipt for a sent message |
| server → client | `chat:meetup` | Meetup proposal created or answered |
| server → client | `talk:matched` | Talk Now found a partner for the waiting user |

The chat screen subscribes in `client/src/app/chats/[id].tsx`; the Talk Now screens subscribe in `client/src/app/talk-now.tsx` and `client/src/app/match.tsx`.

Sockets are only admitted for accounts with completed onboarding, and browser origins are checked against `CLIENT_ORIGIN` the same way as HTTP CORS.

## Data and storage

- SQLite is the source of truth. The schema is created and upgraded idempotently at startup (`server/src/db/sqlite.ts`), including a one-way migration that clears previously self-asserted verified badges without touching accounts (`server/src/db/verificationMigration.ts`).
- Profile photos live in the SQLite store and are re-encoded with `sharp`.
- The SQLite, in-process rate limiters and Socket.IO state are single-instance: run one API process per database, and back up with the SQLite backup API or a quiesced volume snapshot (see the runbook).
- Supabase is optional. When its keys are set the server keeps a mirror and the migrations in `server/supabase/migrations/` describe the PostgreSQL schema; it is not a failover database and those migrations should not be applied to production without review.

## Tests

```bash
npm test                     # from the repository root
```

That runs:

```bash
npm --prefix client run test:config     # node --test test/endpoint.test.cjs
npm --prefix server test                # tsc build, then node --test "test/*.test.mjs"
```

The server suite builds first and then exercises the compiled output: browser origin rules, chat regression, discovery and geo helpers, email transport reporting, end-to-end journeys, profile photo handling, and the verification migration.

Extra suites exist outside the npm script globs and can be run directly:

```bash
cd server && npm run build && node --test tests/onboarding.test.mjs
cd client && node --test tests/profile-save.test.cjs
```

Other useful commands:

```bash
npm --prefix client run lint            # expo lint
npm --prefix client run validate:release  # rejects demo mode, localhost, non-HTTPS or malformed EXPO_PUBLIC_API_URL
```

## Build and release

**Web export**

```bash
cd client
export EXPO_PUBLIC_API_URL=https://api.example.com/api
npm run validate:release
npm run build:web        # static export in client/dist, serve with an SPA fallback
```

**Android APK with EAS**

```bash
cd client
eas build --platform android --profile preview      # internal APK
eas build --platform android --profile production   # store-signed AAB
```

**Android APK without EAS** (JDK 17 and the Android SDK required)

```bash
cd client
export VIBEMATCH_BUILD_ENV=preview
export EXPO_PUBLIC_API_URL=https://staging-api.example.com/api
npm run validate:release
npx expo prebuild --platform android --no-install
cd android && ./gradlew assembleRelease --no-daemon
```

GitHub Actions workflows do the same builds: `.github/workflows/build-apk.yml` (EAS, needs `EXPO_TOKEN` and the `EXPO_PUBLIC_API_URL` variable in a `preview` environment) and `.github/workflows/build-apk-local.yml` (Gradle, no Expo credentials).

Deployment targets, hosting dashboard settings, backup rules and the beta checklist are in [docs/BETA-RUNBOOK.md](docs/BETA-RUNBOOK.md); client environment and signing details are in [client/RELEASE.md](client/RELEASE.md).

## Known limitations

- Face/liveness verification is not integrated: `POST /api/profile/verify` returns `503` and no biometric data is collected.
- Email OTP is the only sign-in method. Phone OTP, password login and two-step verification are closed (`410`), and legacy accounts without an email address need a support-led recovery path.
- The API is designed for a single instance per SQLite file; horizontal scaling needs a different store and shared rate limiting.
- Web sessions use bearer tokens in the client, with no cross-site cookie authentication.

## Other work in this repository

Pull request [#1](https://github.com/thegkc77-afk/social_discovery_app/pull/1) (branch `dev`, open) contains a separate, unmerged backend: a NestJS service with Prisma over PostgreSQL, Jest tests and its own Expo `frontend/` directory. The default branch described above uses the Express + SQLite API in `server/`; the NestJS backend is not part of `main` and is kept for review.
