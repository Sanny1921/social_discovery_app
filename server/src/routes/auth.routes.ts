import { Router, Response } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { db, User } from '../db/store.js';
import { ENV } from '../config/env.js';
import { getOnboardingProgress } from '../services/onboarding.service.js';
import { authMiddleware, AuthenticatedRequest, generateToken } from '../middleware/auth.js';
import { isEmailConfigured, sendEmailOtp } from '../services/email.service.js';
import { TERMS_VERSION } from '../content/legal.js';

const router = Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const RESEND_COOLDOWN_MS = 60_000;
const SEND_WINDOW_MS = 15 * 60_000;
const MAX_SUCCESS_SENDS_PER_WINDOW = 5;
const MAX_FAILED_SENDS_PER_WINDOW = 10;
const MAX_IP_REQUESTS_PER_HOUR = 30;
const VERIFY_WINDOW_MS = ENV.OTP_EXPIRY_MINUTES * 60_000;
const MAX_VERIFY_ATTEMPTS = 5;

const successSendLog = new Map<string, number[]>();
const failedSendLog = new Map<string, number[]>();
const ipSendLog = new Map<string, number[]>();
const verifyAttemptLog = new Map<string, number[]>();
const inFlightSends = new Set<string>();

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return '***';
  return `${local.slice(0, 1)}***@${domain}`;
}

function pruneWindow(map: Map<string, number[]>, key: string, windowMs: number): number[] {
  const now = Date.now();
  const list = (map.get(key) || []).filter((t) => now - t < windowMs);
  map.set(key, list);
  return list;
}

function checkSendEligibility(email: string, ip: string): { allowed: boolean; retryAfterSeconds: number; reason?: string } {
  const now = Date.now();
  const ipHits = pruneWindow(ipSendLog, ip, 3600_000);
  if (ipHits.length >= MAX_IP_REQUESTS_PER_HOUR) {
    const retryAfterSeconds = Math.max(1, Math.ceil((ipHits[0] + 3600_000 - now) / 1000));
    return { allowed: false, retryAfterSeconds, reason: 'Too many requests from this network. Please wait before trying again.' };
  }

  const successHits = pruneWindow(successSendLog, email, SEND_WINDOW_MS);
  if (successHits.length >= MAX_SUCCESS_SENDS_PER_WINDOW) {
    const retryAfterSeconds = Math.max(1, Math.ceil((successHits[0] + SEND_WINDOW_MS - now) / 1000));
    return { allowed: false, retryAfterSeconds, reason: `Maximum ${MAX_SUCCESS_SENDS_PER_WINDOW} codes reached. Wait before requesting another.` };
  }

  if (successHits.length > 0) {
    const elapsed = now - successHits[successHits.length - 1];
    if (elapsed < RESEND_COOLDOWN_MS) {
      const retryAfterSeconds = Math.max(1, Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000));
      return { allowed: false, retryAfterSeconds, reason: `Please wait ${retryAfterSeconds}s before requesting another code.` };
    }
  }

  const failedHits = pruneWindow(failedSendLog, email, SEND_WINDOW_MS);
  if (failedHits.length >= MAX_FAILED_SENDS_PER_WINDOW) {
    const retryAfterSeconds = Math.max(1, Math.ceil((failedHits[0] + SEND_WINDOW_MS - now) / 1000));
    return { allowed: false, retryAfterSeconds, reason: 'Email delivery failed repeatedly. Please wait a few minutes and try again.' };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}

function sanitizeUser(user: User) {
  const { passwordHash, ...safe } = user;
  return safe;
}

function termsState(user: User) {
  return {
    version: TERMS_VERSION,
    accepted: user.termsVersion === TERMS_VERSION,
    acceptedAt: user.termsAcceptedAt ?? null,
  };
}

// Step 1 of login/signup: email a 6-digit code via Nodemailer + Gmail SMTP.
const handleSendEmailOtp = async (req: any, res: Response) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return res.status(400).json({ success: false, message: 'Enter a valid email address' });
  }
  if (!isEmailConfigured()) {
    return res.status(503).json({ success: false, message: 'Email service is not configured on the server' });
  }

  if (inFlightSends.has(email)) {
    return res.status(429).json({
      success: false,
      message: 'An OTP request is already in progress. Please wait a moment.',
      retryAfter: 5,
      retryAfterSeconds: 5,
    });
  }

  const clientIp = req.ip || 'unknown';
  const eligibility = checkSendEligibility(email, clientIp);
  if (!eligibility.allowed) {
    res.setHeader('Retry-After', String(eligibility.retryAfterSeconds));
    return res.status(429).json({
      success: false,
      message: eligibility.reason || 'Too many codes requested. Wait a moment and try again.',
      retryAfter: eligibility.retryAfterSeconds,
      retryAfterSeconds: eligibility.retryAfterSeconds,
    });
  }

  inFlightSends.add(email);
  try {
    const ipHits = pruneWindow(ipSendLog, clientIp, 3600_000);
    ipHits.push(Date.now());
    ipSendLog.set(clientIp, ipHits);

    const otpCode = crypto.randomInt(100000, 1000000).toString();
    db.createOtp(email, otpCode, ENV.OTP_EXPIRY_MINUTES);

    const delivery = await sendEmailOtp(email, otpCode);
    if (!delivery.sent) {
      // Clean up unusable OTP record and do NOT activate the 60s successful-send cooldown
      db.deleteOtp(email);
      const failedHits = pruneWindow(failedSendLog, email, SEND_WINDOW_MS);
      failedHits.push(Date.now());
      failedSendLog.set(email, failedHits);

      console.warn(`[Auth] Nodemailer OTP delivery failed: ${delivery.reason || 'unknown'}`);
      return res.status(502).json({
        success: false,
        message: 'Could not send verification email right now. Please try again shortly.',
      });
    }

    const successHits = pruneWindow(successSendLog, email, SEND_WINDOW_MS);
    successHits.push(Date.now());
    successSendLog.set(email, successHits);
    verifyAttemptLog.delete(email);

    const retryAfter = Math.ceil(RESEND_COOLDOWN_MS / 1000);
    const expiresIn = ENV.OTP_EXPIRY_MINUTES * 60;

    console.log('[Auth] Gmail SMTP accepted an OTP email');
    return res.json({
      success: true,
      message: 'Verification code sent successfully',
      expiresIn,
      retryAfter,
      cooldownSeconds: retryAfter,
      expiresInSeconds: expiresIn,
    });
  } finally {
    inFlightSends.delete(email);
  }
};

// Step 2: check the 6-digit code, invalidate it, and issue a JWT session token.
const handleVerifyEmailOtp = async (req: any, res: Response) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const otp = typeof req.body?.otp === 'string' ? req.body.otp.trim() : '';
  const acceptedTerms = req.body?.acceptedTerms === true;
  if (!EMAIL_RE.test(email) || !/^\d{6}$/.test(otp)) {
    return res.status(400).json({ success: false, message: 'Valid email and 6-digit code required' });
  }

  const attempts = pruneWindow(verifyAttemptLog, email, VERIFY_WINDOW_MS);
  if (attempts.length >= MAX_VERIFY_ATTEMPTS) {
    const retryAfterSeconds = Math.max(1, Math.ceil((attempts[0] + VERIFY_WINDOW_MS - Date.now()) / 1000));
    res.setHeader('Retry-After', String(retryAfterSeconds));
    return res.status(429).json({
      success: false,
      message: 'Too many incorrect attempts. Please request a new code.',
      retryAfter: retryAfterSeconds,
      retryAfterSeconds,
    });
  }

  // Terms are checked before the code is consumed, so someone who forgot the
  // checkbox can tick it and submit the same code again.
  const existingAccount = db.findUserByEmail(email);
  if (!existingAccount && !acceptedTerms) {
    return res.status(400).json({
      success: false,
      code: 'TERMS_REQUIRED',
      message: 'Accept the Terms of Service and Privacy Policy to create an account.',
    });
  }

  const verification = db.verifyOtpDetailed(email, otp, MAX_VERIFY_ATTEMPTS);
  if (!verification.valid) {
    attempts.push(Date.now());
    verifyAttemptLog.set(email, attempts);

    console.warn(`[Auth] Email OTP verification failed for ${maskEmail(email)} (${verification.reason})`);

    if (verification.reason === 'max_attempts') {
      return res.status(429).json({
        success: false,
        message: 'Too many incorrect attempts. Please request a new verification code.',
        retryAfter: 60,
        retryAfterSeconds: 60,
      });
    }
    if (verification.reason === 'expired') {
      return res.status(400).json({
        success: false,
        message: 'Verification code has expired. Please request a new one.',
      });
    }
    return res.status(400).json({ success: false, message: 'Invalid or expired verification code' });
  }

  verifyAttemptLog.delete(email);

  let user = existingAccount;
  let isNewUser = false;
  if (!user) {
    isNewUser = true;
    const now = new Date().toISOString();
    const passwordHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
    user = await db.createUser({
      id: uuidv4(),
      name: `Vibe_${email.split('@')[0].slice(0, 12)}`,
      email,
      phone: null,
      passwordHash,
      dateOfBirth: null,
      avatar: '',
      photos: [],
      interests: [],
      intents: [],
      isVerified: false,
      phoneVerified: false,
      twoFactorEnabled: false,
      accountStatus: 'active',
      createdAt: now,
      updatedAt: now,
    });
  }

  if (user.accountStatus !== 'active') {
    return res.status(403).json({ success: false, message: 'This account is not active' });
  }

  if (acceptedTerms && user.termsVersion !== TERMS_VERSION) {
    user = db.acceptTerms(user.id, TERMS_VERSION) ?? user;
  }

  const onboarding = getOnboardingProgress(user);
  return res.json({
    success: true,
    token: generateToken(user.id),
    user: sanitizeUser(user),
    isNewUser,
    terms: termsState(user),
    profileComplete: onboarding.completed,
    onboarding,
  });
};

router.post('/send-email-otp', handleSendEmailOtp);
router.post('/email/send', handleSendEmailOtp);
router.post('/verify-email-otp', handleVerifyEmailOtp);
router.post('/email/verify', handleVerifyEmailOtp);

// Phone/password sign-in paths are closed.
const closed = (_req: any, res: Response) =>
  res.status(410).json({ success: false, message: 'This sign-in method is not available. Use email login.' });
router.post('/otp/send', closed);
router.post('/otp/verify', closed);
router.post('/signup', closed);
router.post('/login', closed);
router.post('/2fa/verify', closed);
router.post('/2fa/enable', closed);
router.post('/2fa/disable', closed);

router.get('/2fa/status', authMiddleware, (_req: AuthenticatedRequest, res: Response) =>
  res.json({ success: true, twoFactorEnabled: false, phone: null, phoneMasked: null })
);

router.get('/me', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ success: false, message: 'Not authenticated' });
  const fresh = db.findUserById(req.user.id);
  const user = fresh || req.user;
  const onboarding = getOnboardingProgress(user);
  return res.json({
    success: true,
    user: sanitizeUser(user),
    terms: termsState(user),
    profileComplete: onboarding.completed,
    onboarding,
  });
});

export default router;
