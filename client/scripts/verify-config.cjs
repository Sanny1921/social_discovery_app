const { validateReleaseEnvironment } = require('../src/config/endpoint');

try {
  validateReleaseEnvironment(process.env);
  console.log('Release API configuration validated.');
} catch (error) {
  console.error(error.message);
  if (!process.env.EXPO_PUBLIC_API_URL?.trim()) {
    if (process.env.GITHUB_ACTIONS === 'true') {
      console.error('Set EXPO_PUBLIC_API_URL as a GitHub Actions variable under Settings → Environments → preview, then rerun the APK workflow.');
    } else {
      console.error('Set EXPO_PUBLIC_API_URL to the verified HTTPS backend endpoint in the environment running this build.');
    }
  }
  process.exitCode = 1;
}
