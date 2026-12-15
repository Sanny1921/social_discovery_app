const { createHash } = require('node:crypto');
const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

// Expo inlines public frontend config at bundle time. Partition Metro's
// transform cache so reusing a build host never reuses another API's bundle.
const configFingerprint = createHash('sha256')
  .update(JSON.stringify(Object.entries(process.env)
    .filter(([name]) => name.startsWith('EXPO_PUBLIC_') || name === 'VIBEMATCH_BUILD_ENV')
    .sort(([a], [b]) => a.localeCompare(b))))
  .digest('hex');
config.cacheVersion = `${config.cacheVersion}-${configFingerprint}`;

module.exports = config;
