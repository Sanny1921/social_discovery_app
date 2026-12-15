// One parser for Expo runtime, release config, and CI. Use a portable grammar
// rather than relying on inconsistent native URL implementations.
const API_URL = /^(https?):\/\/([a-z0-9.-]+)(?::(\d{1,5}))?(?:\/(?:api\/?)?)?$/i;
const HOST_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const INTERNAL_NAMES = /(?:^|\.)(?:localhost|local|lan|internal|test|invalid|example|onion|home\.arpa)$/;
const PUBLIC_ENDPOINT_ERROR =
  'EXPO_PUBLIC_API_URL must be a public HTTPS API origin (with optional /api) for release builds.';

function getConfiguredEndpoints(value, release) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(release ? PUBLIC_ENDPOINT_ERROR : 'EXPO_PUBLIC_API_URL is empty.');
  }
  const match = API_URL.exec(value.trim());
  if (!match) throw new Error(release ? PUBLIC_ENDPOINT_ERROR : 'EXPO_PUBLIC_API_URL must be an HTTP(S) API origin (with optional /api).');

  const scheme = match[1].toLowerCase();
  const host = match[2].toLowerCase();
  const labels = host.split('.');
  const port = match[3] ? Number(match[3]) : undefined;
  if (host.length > 253 || labels.some((label) => !HOST_LABEL.test(label)) ||
      (port !== undefined && (port < 1 || port > 65535))) {
    throw new Error(release ? PUBLIC_ENDPOINT_ERROR : 'EXPO_PUBLIC_API_URL has an invalid host or port.');
  }
  if (release && (scheme !== 'https' || labels.length < 2 || !/[a-z]/.test(labels.at(-1)) || INTERNAL_NAMES.test(host))) {
    throw new Error(PUBLIC_ENDPOINT_ERROR);
  }

  const origin = `${scheme}://${host}${port && !((scheme === 'https' && port === 443) || (scheme === 'http' && port === 80)) ? `:${port}` : ''}`;
  return { apiBaseUrl: `${origin}/api`, socketBaseUrl: origin };
}

function validateReleaseEnvironment(env) {
  if (env.EXPO_PUBLIC_DEMO_MODE === 'true') {
    throw new Error('Demo mode is not allowed in an Android or web release.');
  }
  return getConfiguredEndpoints(env.EXPO_PUBLIC_API_URL, true);
}

module.exports = { getConfiguredEndpoints, validateReleaseEnvironment };
