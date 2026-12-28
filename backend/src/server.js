
import 'dotenv/config';

import express from 'express';
import cors from 'cors';
import cron from 'node-cron';
import { fileURLToPath } from 'node:url';

import { connectDB } from './config/db.js';
import { verifyOwnerDelivery } from './services/email.js';

import authRoutes from './routes/authRoutes.js';
import customerRoutes from './routes/customerRoutes.js';
import campaignRoutes from './routes/campaignRoutes.js';
import whatsappRoutes from './routes/whatsappRoutes.js';

import { auth } from './middleware/authMiddleware.js';
import { runReminders } from './services/reminderService.js';

const app = express();

const PORT = Number(process.env.PORT) || 5000;
const paused = process.env.PAUSE_REMINDERS !== 'false';
const TIMEZONE = 'Asia/Kolkata';
let lastReminderCheck = null;

app.use(
  cors({
    origin: process.env.FRONTEND_URL || 'http://localhost:5173'
  })
);

// Parse webhook bytes before the general JSON parser.
app.use('/api/whatsapp', whatsappRoutes);
app.use(express.json({ limit: '5mb' }));

// Health check
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    mode: process.env.WHATSAPP_MODE || 'simulation',
    scheduler: paused ? 'paused' : 'Daily from 9 am IST',
    reminderCheck: lastReminderCheck
  });
});

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/customers', auth, customerRoutes);
app.use('/api/campaigns', auth, campaignRoutes);
const dashboard = fileURLToPath(new URL('../../frontend/dist/', import.meta.url));
app.use(express.static(dashboard));
app.get(/^\/(?!api(?:\/|$)).*/, (req, res) => res.sendFile('index.html', { root: dashboard }));

// Central error handler
app.use((err, req, res, next) => {
  console.error('API error:', err.message);

  res.status(err.status || 500).json({
    message: 'Request failed'
  });
});

let reminderJobRunning = false;

async function processDailyReminders() {
  if (reminderJobRunning) {
    console.warn('Reminder job skipped: previous run is still active.');
    return;
  }

  reminderJobRunning = true;
  const startedAt = new Date().toISOString();
  lastReminderCheck = { startedAt, state: 'running' };

  try {
    const result = await runReminders();
    lastReminderCheck = { startedAt, state: result.failed ? 'failed' : 'completed' };

    console.log('Daily service reminders completed:', result);
  } catch (error) {
    lastReminderCheck = { startedAt, state: 'failed' };
    console.error('Daily reminder job failed:', error.message);
  } finally {
    reminderJobRunning = false;
  }
}

async function startServer() {
  try {
    if (process.env.NODE_ENV === 'production') {
      if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32 ||
          process.env.JWT_SECRET === 'replace_with_a_long_random_secret') {
        throw new Error('Configure a private JWT_SECRET before deploying');
      }
      for (const name of ['JWT_SECRET', 'MONGODB_URI', 'WHATSAPP_VERIFY_TOKEN',
        'WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_API_VERSION']) {
        if (!process.env[name]?.trim()) throw new Error('Missing ' + name);
      }
      if (process.env.WHATSAPP_MODE !== 'cloud') throw new Error('Set WHATSAPP_MODE=cloud');
      if (!/^[a-f0-9]{32}$/i.test(process.env.META_APP_SECRET || '')) {
        throw new Error('Check META_APP_SECRET in the hosting settings');
      }
    }
    // Connect to MongoDB before starting the scheduler or API.
    await connectDB();
    if (process.env.NODE_ENV === 'production') await verifyOwnerDelivery();

    // Include dates entered after 9 am and same-day restarts.
    if (!paused && process.env.WHATSAPP_MODE === 'cloud') {
      cron.schedule('0 9-18 * * *', processDailyReminders, { timezone: TIMEZONE });
      const hour = Number(new Intl.DateTimeFormat('en-GB', {timeZone:TIMEZONE,hour:'2-digit'}).format(new Date()));
      if (hour >= 9 && hour <= 18) void processDailyReminders();
    }

    app.listen(PORT, () => {
      console.log(`API running on http://localhost:${PORT}`);
      console.log(paused ? 'Automatic reminders paused' : `Reminder scheduler: daily at 09:00 ${TIMEZONE}`);
      console.log(
        `WhatsApp mode: ${process.env.WHATSAPP_MODE || 'simulation'}`
      );
    });
  } catch (error) {
    console.error('Failed to start server:', error.message);
    process.exit(1);
  }
}

startServer();
