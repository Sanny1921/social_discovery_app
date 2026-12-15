import fs from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
if (process.env.NODE_ENV !== 'test' || !process.env.VIBEMATCH_QA_MAIL_PATH) throw new Error('Test mail capture requires an isolated test process.');
const require = createRequire(path.resolve(process.cwd(), 'package.json'));
const packagePath = require.resolve('nodemailer/package.json');
const meta = require(packagePath);
const mailer = (await import(pathToFileURL(path.resolve(path.dirname(packagePath), meta.exports?.['.']?.import ?? meta.main)).href)).default;
mailer.createTransport = () => ({
  verify: async () => true,
  sendMail: async ({to, subject}) => {
    const code = subject.match(/\b\d{6}\b/)?.[0];
    if (!code || typeof to !== 'string' || !to.endsWith('@vibematch.example')) throw new Error('Invalid test capture envelope');
    fs.appendFileSync(process.env.VIBEMATCH_QA_MAIL_PATH, JSON.stringify({ to, code })+'\n', {mode: 0o600});
    return { messageId:'test-only',accepted:[to],rejected:[] };
  }
});
