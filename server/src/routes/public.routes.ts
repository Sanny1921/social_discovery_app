import { Router, Request, Response } from 'express';
import crypto from 'node:crypto';
import { ENV } from '../config/env.js';
import { WindowCounter } from '../lib/rateLimit.js';
import { db } from '../db/store.js';
import { isEmailConfigured, sendAccountDeletionEmail } from '../services/email.service.js';
import {
  CONTACT_EMAIL,
  PRIVACY_SECTIONS,
  PRIVACY_TITLE,
  PRIVACY_UPDATED,
  TERMS_SECTIONS,
  TERMS_TITLE,
  TERMS_UPDATED,
  type LegalSection,
} from '../content/legal.js';

const router = Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const requests = new WindowCounter(3_600_000, 5_000);
const MAX_REQUESTS_PER_HOUR = 5;

/**
 * Base URL for links sent by email. It comes from configuration, never from the
 * request's Host header, so a forged header cannot redirect a token to another
 * domain. PUBLIC_BASE_URL wins; otherwise the first configured client origin is
 * used, which is the same origin the runbook deploys the web app and API on.
 */
function publicBaseUrl(req: Request): string {
  if (ENV.PUBLIC_BASE_URL) return ENV.PUBLIC_BASE_URL;
  const configured = ENV.CLIENT_ORIGIN.split(',').map((origin) => origin.trim())
    .filter((origin) => origin && origin !== '*');
  if (configured.length) return configured[0].replace(/\/+$/, '');
  return `${req.protocol}://${req.get('host')}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function layout(title: string, body: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
  :root { color-scheme: light; }
  body { margin: 0; background: #FFF6F8; color: #241018; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; line-height: 1.6; }
  main { max-width: 680px; margin: 0 auto; padding: 40px 20px 64px; }
  .card { background: #fff; border: 1px solid #F3D7E1; border-radius: 18px; padding: 28px; box-shadow: 0 6px 24px rgba(232, 64, 127, 0.06); }
  h1 { font-size: 26px; line-height: 1.25; margin: 0 0 6px; }
  h2 { font-size: 17px; margin: 26px 0 8px; }
  p { margin: 0 0 12px; }
  .meta { color: #7A6270; font-size: 14px; margin-bottom: 22px; }
  label { display: block; font-weight: 600; margin: 18px 0 6px; font-size: 15px; }
  input, textarea { width: 100%; box-sizing: border-box; padding: 12px 14px; border: 1.5px solid #F0CBD9; border-radius: 12px; font: inherit; background: #FFFDFD; }
  textarea { min-height: 88px; resize: vertical; }
  button { margin-top: 20px; width: 100%; padding: 15px; border: 0; border-radius: 14px; background: #E8407F; color: #fff; font-size: 16px; font-weight: 700; }
  a { color: #C2286A; }
  .note { background: #FFF1F5; border-radius: 12px; padding: 14px 16px; font-size: 14px; color: #5B3346; }
  .ok { background: #ECFDF3; border: 1px solid #BBF7D0; color: #14532D; border-radius: 12px; padding: 16px; }
  .err { background: #FEF2F2; border: 1px solid #FECACA; color: #7F1D1D; border-radius: 12px; padding: 16px; }
  ul { padding-left: 20px; }
  footer { margin-top: 28px; color: #7A6270; font-size: 13px; text-align: center; }
</style>
</head>
<body><main>${body}<footer>VibeMatch · <a href="/legal/privacy">Privacy</a> · <a href="/legal/terms">Terms</a> · <a href="/delete-account">Delete account</a></footer></main></body>
</html>`;
}

function legalPage(title: string, updated: string, sections: LegalSection[]): string {
  const body = sections
    .map((section) => `<h2>${escapeHtml(section.heading)}</h2>${section.paragraphs
      .map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`)
      .join('')}`)
    .join('');
  return layout(title, `<div class="card"><h1>${escapeHtml(title)}</h1>
    <p class="meta">Last updated ${escapeHtml(updated)}</p>${body}
    <p class="note">Questions: <a href="mailto:${escapeHtml(CONTACT_EMAIL)}">${escapeHtml(CONTACT_EMAIL)}</a></p></div>`);
}

router.get('/legal/terms', (_req: Request, res: Response) => {
  res.type('html').send(legalPage(TERMS_TITLE, TERMS_UPDATED, TERMS_SECTIONS));
});

router.get('/legal/privacy', (_req: Request, res: Response) => {
  res.type('html').send(legalPage(PRIVACY_TITLE, PRIVACY_UPDATED, PRIVACY_SECTIONS));
});

router.get('/delete-account', (_req: Request, res: Response) => {
  res.type('html').send(layout('Delete your VibeMatch account', `
    <div class="card">
      <h1>Delete your VibeMatch account</h1>
      <p class="meta">This page works without the app, for anyone who can no longer sign in.</p>
      <p>Enter the email address you used for VibeMatch. We will send a confirmation link to that address. Opening the link deletes the account and everything attached to it.</p>
      <p class="note">Deleting your account removes your profile, photos, interests, saved location, matches, messages, meetup invitations, notification tokens, and the reports you filed. It cannot be undone.</p>
      <form method="post" action="/delete-account">
        <label for="email">Email address</label>
        <input id="email" name="email" type="email" required maxlength="254" autocomplete="email" placeholder="you@example.com">
        <label for="reason">Anything you want to tell us (optional)</label>
        <textarea id="reason" name="reason" maxlength="500"></textarea>
        <button type="submit">Send confirmation link</button>
      </form>
      <p class="meta" style="margin-top:18px">Prefer the app? Settings → Delete account.</p>
    </div>`));
});

router.post('/delete-account', async (req: Request, res: Response) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';

  const ip = req.ip || 'unknown';
  if (requests.hits(ip).length >= MAX_REQUESTS_PER_HOUR) {
    res.status(429).type('html').send(layout('Too many requests', `
      <div class="card"><h1>Too many requests</h1>
      <p>Please wait an hour before requesting another deletion link, or write to
      <a href="mailto:${escapeHtml(CONTACT_EMAIL)}">${escapeHtml(CONTACT_EMAIL)}</a>.</p></div>`));
    return;
  }
  requests.add(ip);

  if (!EMAIL_RE.test(email) || email.length > 254) {
    res.status(400).type('html').send(layout('Check the email address', `
      <div class="card"><h1>Check the email address</h1>
      <p>That does not look like a valid email address.</p>
      <p><a href="/delete-account">Try again</a></p></div>`));
    return;
  }

  if (!isEmailConfigured()) {
    res.status(503).type('html').send(layout('Email is not available right now', `
      <div class="card"><h1>Email is not available right now</h1>
      <p>We cannot send the confirmation link at the moment. Please delete the account from
      Settings inside the app, or write to <a href="mailto:${escapeHtml(CONTACT_EMAIL)}">${escapeHtml(CONTACT_EMAIL)}</a>
      and we will delete it for you.</p></div>`));
    return;
  }

  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  db.createDeletionRequest(email, tokenHash, reason, 60);

  const link = `${publicBaseUrl(req)}/delete-account/confirm?token=${token}`;

  const delivery = await sendAccountDeletionEmail(email, link);
  if (!delivery.sent) {
    console.warn('[DeleteAccount] Confirmation email could not be sent');
    res.status(502).type('html').send(layout('We could not send the email', `
      <div class="card"><h1>We could not send the email</h1>
      <p>Please try again in a few minutes, delete the account from Settings in the app, or write to
      <a href="mailto:${escapeHtml(CONTACT_EMAIL)}">${escapeHtml(CONTACT_EMAIL)}</a>.</p></div>`));
    return;
  }

  res.type('html').send(layout('Check your email', `
    <div class="card"><h1>Check your email</h1>
    <p>If an account exists for <strong>${escapeHtml(email)}</strong>, a confirmation link is on its way.
    The link works for 60 minutes and can be used once.</p>
    <p class="meta">Nothing has been deleted yet.</p></div>`));
});

router.get('/delete-account/confirm', (req: Request, res: Response) => {
  const token = typeof req.query.token === 'string' ? req.query.token : '';
  const fail = (heading: string, message: string) => res.status(400).type('html').send(layout(heading, `
    <div class="card"><h1>${escapeHtml(heading)}</h1><p>${escapeHtml(message)}</p>
    <p><a href="/delete-account">Request a new link</a></p></div>`));

  if (!/^[a-f0-9]{64}$/i.test(token)) return fail('This link is not valid', 'The deletion link is incomplete. Request a new one.');

  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const request = db.findDeletionRequestByTokenHash(tokenHash);
  if (!request) return fail('This link is not valid', 'The deletion link was not found. Request a new one.');
  if (request.status === 'confirmed') {
    res.type('html').send(layout('Already deleted', `
      <div class="card"><div class="ok"><strong>This account was already deleted.</strong></div>
      <p class="meta" style="margin-top:16px">If this was not you, write to ${escapeHtml(CONTACT_EMAIL)}.</p></div>`));
    return;
  }
  if (new Date(request.expires_at).getTime() < Date.now()) {
    return fail('This link has expired', 'Deletion links work for 60 minutes. Request a new one.');
  }

  const deleted = db.deleteAccountByEmail(request.email);
  db.confirmDeletionRequest(request.id);

  res.type('html').send(layout('Account deleted', `
    <div class="card"><h1>Account deleted</h1>
    <div class="ok">${deleted
      ? 'Your VibeMatch account and its data have been deleted.'
      : 'There was no VibeMatch account for that email address, so there was nothing left to delete.'}</div>
    <p style="margin-top:16px">Removed: profile details, photos, interests, saved location, matches, messages,
    meetup invitations, notification tokens and the reports you filed.</p>
    <p class="meta">You can create a new account at any time. Thank you for trying VibeMatch.</p></div>`));
});

export default router;
