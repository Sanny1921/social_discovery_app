const { validateReleaseEnvironment } = require('../src/config/endpoint');

try {
  validateReleaseEnvironment(process.env);
  console.log('Release API configuration validated.');
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
