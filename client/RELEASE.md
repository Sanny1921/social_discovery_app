# VibeMatch environment and build setup

The API expects requests under `/api`. Set `EXPO_PUBLIC_API_URL` to the
backend origin with or without `/api`. The frontend derives its HTTP and
Socket.IO endpoints from that same value. This URL is public build
configuration, not a credential. Never prefix a database password, JWT
secret, Expo access token, or private provider key with `EXPO_PUBLIC_`.

## Development

Run the API on port 5000. From `client/`, use `npm ci` and `npm run web`
or `npm start`. A local web browser and iOS simulator can use
`http://localhost:5000/api`. For an Android emulator use
`http://10.0.2.2:5000/api`. On a physical device use the development
machine's reachable LAN address in `.env.local`; a Metro tunnel alone
does not proxy the API. To try preview/production endpoints during
development, set the HTTPS URL explicitly instead.

## Preview and production

- Set `EXPO_PUBLIC_API_URL` independently in your Expo EAS **development**,
  **preview**, and **production** environments. The preview environment
  should point to staging; production should point to the live API.
  EAS build profiles select those environments by name.
- In GitHub Actions, create a **preview** environment with the public
  repository variable `EXPO_PUBLIC_API_URL` set to the same staging API
  value as EAS preview. The hosted EAS workflow also needs `EXPO_TOKEN`
  as a GitHub secret. The local APK workflow does not require Expo
  credentials or use EAS quotas.
- Configure server `CLIENT_ORIGIN` with exact allowed web origins, e.g.
  `https://app.example.com,https://preview.example.com`. Do not include
  paths, slashes, or wildcards. Configure the reverse proxy for HTTPS
  and Socket.IO upgrade requests on the same host. Native clients
  without an Origin header still require normal endpoint authorization.
- The release validator rejects missing URLs, non-HTTPS URLs, localhost,
  IP literals, private suffixes, credentials in URLs, and demo mode.
  It checks the shape of the configuration, not DNS, TLS, or whether
  the backend is reachable from a phone. The Metro transform cache is scoped
  to public build variables to prevent cross-environment bundle reuse.

### Web export (run from `client/`)

```bash
npm ci
export EXPO_PUBLIC_API_URL=https://api.example.com/api # replace with staging/live HTTPS URL
npm run validate:release
npm run build:web
```

Serve `dist/` over HTTPS, with an SPA fallback to `index.html` for
client routes. No deploy is performed by these commands. Rebuild to
change the public URL. Verify the target API health endpoint, browser
CORS, authenticated requests, and a Socket.IO connection from the target
origin before a release.

### Internal preview APK with EAS (run from `client/`)

```bash
npm ci
eas build --platform android --profile preview
```

Set the corresponding EAS environment values first. Migrating to a
store-signed Android App Bundle is a separate operation:
`eas build --platform android --profile production`, with the production
environment and approved signing credentials. Building does not submit
to a store.

### Internal APK without EAS (run from `client/` on a clean checkout)

Requires JDK 17, a configured Android SDK, and outbound Gradle access.

```bash
npm ci
export VIBEMATCH_BUILD_ENV=preview
export EXPO_PUBLIC_API_URL=https://staging-api.example.com/api # replace with staging HTTPS URL
npm run validate:release
npx expo prebuild --platform android --no-install
cd android
./gradlew assembleRelease --no-daemon
```

The GitHub **Build Android APK (local, no EAS)** workflow performs the
same internal build. The template debug signing is for internal testing
only, not a Play Store release. Install it on a real Android device and
test REST and Socket.IO over the configured HTTPS API before inviting
beta testers.

## Account security availability

Email one-time codes remain the sign-in method. Phone-based two-step
verification is not available and is not offered in Settings. The
backend continues to reject legacy enrollment, verification, and disable
requests without changing account state. Enrollment, recovery, and
secure disabling must be implemented and tested before exposing 2FA.
