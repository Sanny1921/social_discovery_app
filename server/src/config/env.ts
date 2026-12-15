import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverRoot = path.resolve(__dirname, '../..');

const candidatePaths = [
  path.resolve(process.cwd(), '.env.local'),
  path.resolve(process.cwd(), '.env'),
  path.resolve(serverRoot, '.env.local'),
  path.resolve(serverRoot, '.env'),
];

for (const p of candidatePaths) {
  if (fs.existsSync(p)) {
    dotenv.config({ path: p, override: false });
  }
}

function resolveJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim() || '';
  const production = process.env.NODE_ENV === 'production';
  if (secret && secret !== 'replace_with_secure_jwt_secret'
      && (!production || Buffer.byteLength(secret) >= 32)) return secret;
  if (production) throw new Error('Set JWT_SECRET to at least 32 bytes of random data in production');
  // With no configured key, local sessions intentionally expire on restart.
  return randomBytes(32).toString('base64url');
}

export const ENV = {
  PORT: parseInt(process.env.PORT || '5000', 10),
  JWT_SECRET: resolveJwtSecret(),
  CLIENT_ORIGIN: process.env.CLIENT_ORIGIN || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:8081,http://127.0.0.1:8081'),
  SUPABASE_URL: process.env.SUPABASE_URL || '',
  SUPABASE_ANON_KEY: process.env.SUPABASE_ANON_KEY || '',
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  SMTP_HOST: process.env.SMTP_HOST || 'smtp.gmail.com',
  SMTP_PORT: parseInt(process.env.SMTP_PORT || '465', 10),
  SMTP_USER: process.env.SMTP_USER || '',
  SMTP_PASS: process.env.SMTP_PASS || '',
  SMTP_FROM: process.env.SMTP_FROM || '',
  EMAIL_USER: process.env.EMAIL_USER || process.env.SMTP_USER || '',
  EMAIL_PASS: process.env.EMAIL_PASS || process.env.SMTP_PASS || '',
  OTP_EXPIRY_MINUTES: Math.max(1, parseInt(process.env.OTP_EXPIRY_MINUTES || '5', 10) || 5),
  RESEND_API_KEY: process.env.RESEND_API_KEY || '',
  TWILIO_ACCOUNT_SID: process.env.TWILIO_ACCOUNT_SID || '',
  TWILIO_AUTH_TOKEN: process.env.TWILIO_AUTH_TOKEN || '',
  TWILIO_PHONE_NUMBER: process.env.TWILIO_PHONE_NUMBER || '',
  FAST2SMS_API_KEY: process.env.FAST2SMS_API_KEY || '',
};
