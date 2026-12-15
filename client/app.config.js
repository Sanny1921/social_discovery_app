const { validateReleaseEnvironment } = require('./src/config/endpoint');

module.exports = ({ config }) => {
  const release =
    process.env.VIBEMATCH_BUILD_ENV === 'preview' ||
    process.env.VIBEMATCH_BUILD_ENV === 'production' ||
    process.env.NODE_ENV === 'production' ||
    process.argv.slice(2).some((arg) => arg === 'export' || arg === 'export:embed');
  if (release) validateReleaseEnvironment(process.env);
  return config;
};
