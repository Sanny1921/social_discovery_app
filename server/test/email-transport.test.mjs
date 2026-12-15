import assert from 'node:assert/strict';
import { test } from 'node:test';
import nodemailer from 'nodemailer';

test('Gmail delivery is not reported without recipient acceptance and errors are redacted', async () => {
  process.env.EMAIL_USER = 'smtp-owner@example.test';
  process.env.EMAIL_PASS = 'abcd efgh ijkl mnop';
  process.env.NODE_ENV = 'test';
  let result = { messageId: 'generated-even-without-delivery', accepted: [] };
  let failure;
  const realTransport = nodemailer.createTransport;
  nodemailer.createTransport = options => {
    assert.equal(options.auth.pass, 'abcdefghijklmnop');
    return {
      async verify() { if (failure) throw failure; },
      async sendMail() { if (failure) throw failure; return result; },
    };
  };
  try {
    const { sendEmailOtp, sendWelcomeEmail, verifyEmailTransporter } = await import('../dist/services/email.service.js');
    const to = 'recipient@example.test';
    assert.equal((await sendEmailOtp(to, '999999')).sent, false);
    assert.equal((await sendWelcomeEmail(to)).sent, false);
    result = { accepted: ['other@example.test'], messageId: 'other' };
    assert.equal((await sendEmailOtp(to, '999999')).sent, false);
    result = { accepted: [to], messageId: 'accepted' };
    assert.equal((await sendEmailOtp(to, '999999')).sent, true);
    failure = Object.assign(new Error('private value that must not escape'), { code: 'EAUTH', responseCode: 535 });
    assert.deepEqual(await verifyEmailTransporter(), { ok: false, error: 'Gmail rejected SMTP authentication (535)' });
    assert.equal((await sendEmailOtp(to, '999999')).reason, 'Gmail rejected SMTP authentication (535)');
  } finally {
    nodemailer.createTransport = realTransport;
  }
});
