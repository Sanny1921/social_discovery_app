import http from 'http';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import { ENV } from './config/env.js';
import { allowsBrowserOrigin } from './config/browser-origin.js';
import { authMiddleware } from './middleware/auth.js';
import { requireCompleteOnboarding } from './services/onboarding.service.js';
import { initSocketIO } from './socket/index.js';

import authRoutes from './routes/auth.routes.js';
import profileRoutes from './routes/profile.routes.js';
import catalogRoutes from './routes/catalog.routes.js';
import usersRoutes from './routes/users.routes.js';
import talkNowRoutes from './routes/talkNow.routes.js';
import matchesRoutes from './routes/matches.routes.js';
import socialRoutes from './routes/social.routes.js';
import reportsRoutes from './routes/reports.routes.js';
import notificationsRoutes from './routes/notifications.routes.js';
import publicRoutes from './routes/public.routes.js';

const app = express();
const server = http.createServer(app);

// Behind a proxy every request arrives from the proxy's address. Trusting it
// (one hop by default in deployment) is what makes req.ip the caller's address;
// leave TRUST_PROXY unset when the API is reachable directly.
if (ENV.TRUST_PROXY) app.set('trust proxy', ENV.TRUST_PROXY);

app.use(
  cors({
    origin: (origin, done) => done(null, allowsBrowserOrigin(origin, ENV.CLIENT_ORIGIN)),
    allowedHeaders: ['Authorization', 'Content-Type'],
    exposedHeaders: ['Retry-After'],
  })
);
app.use(express.json());
// The public account-deletion page posts a plain HTML form.
app.use(express.urlencoded({ extended: false }));

initSocketIO(server, ENV.CLIENT_ORIGIN);

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', database: 'sqlite', time: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api', catalogRoutes);
app.use('/api/users', authMiddleware, requireCompleteOnboarding, usersRoutes);
app.use('/api/talk-now', authMiddleware, requireCompleteOnboarding, talkNowRoutes);
app.use('/api/matches', authMiddleware, requireCompleteOnboarding, matchesRoutes);
app.use('/api/social', authMiddleware, requireCompleteOnboarding, socialRoutes);
app.use('/api/reports', authMiddleware, requireCompleteOnboarding, reportsRoutes);
app.use('/api/notifications', authMiddleware, notificationsRoutes);

// Public pages: terms, privacy and account deletion. These must stay
// reachable without a session so a locked-out user can still delete data.
app.use('/', publicRoutes);

app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ success: false, message: 'API endpoint not found' });
});

app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  const status = Number.isInteger(err?.status) && err.status >= 400 && err.status <= 599 ? err.status : 500;
  if (status >= 500) console.error('[ServerError]', { name: err?.name, code: err?.code, status });
  const message = status === 413 ? 'Request is too large'
    : status === 400 ? 'Invalid request'
    : status < 500 ? 'Request could not be processed' : 'Internal Server Error';
  res.status(status).json({ success: false, message });
});

import { isSupabaseConfigured, supabase } from './db/supabase.js';
import { isEmailConfigured, verifyEmailTransporter } from './services/email.service.js';

server.listen(ENV.PORT, '0.0.0.0', () => {
  console.log(`🚀 VibeMatch Server running on http://0.0.0.0:${ENV.PORT}`);

  if (isEmailConfigured()) {
    verifyEmailTransporter().then((result) => {
      if (result.ok) {
        console.log('✅ [EmailService] Gmail SMTP transporter verified and ready.');
      } else {
        console.warn(`⚠️  [EmailService] Gmail SMTP verification failed: ${result.error}`);
      }
    });
  } else {
    console.log('⚠️  [EmailService] EMAIL_USER/EMAIL_PASS not configured in server/.env');
  }

  if (isSupabaseConfigured() && supabase) {
    console.log(`📡 Connected to Supabase at: ${ENV.SUPABASE_URL}`);
    supabase
      .from('profiles')
      .select('id')
      .limit(1)
      .then(({ error }) => {
        if (error && error.code === 'PGRST205') {
          console.log('⚡ [Supabase Notice] Tables not created yet in Supabase schema.');
          console.log('👉 Run "server/supabase/migrations/20261110_init.sql" in your Supabase SQL Editor.');
        } else if (!error) {
          console.log('✅ [Supabase] Connected and database schema verified.');
        }
      });
  }
});
