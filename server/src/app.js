import engagement from './routes/engagement.js';
import express from 'express';
import cors from 'cors';

import authRoutes from './routes/auth.js';
import announcementRoutes from './routes/announcements.js';
import departmentRoutes from './routes/departments.js';
import categoryRoutes from './routes/categories.js';
import userRoutes from './routes/users.js';
import notificationRoutes from './routes/notifications.js';
import chatRoutes from './routes/chat.js';
import activityRoutes from './routes/activity.js';

export function createApp() {
  const app = express();

  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    if (req.get('Sec-Fetch-Site') && req.get('Sec-Fetch-Site') !== 'same-origin' &&
        req.method !== 'GET' && req.method !== 'OPTIONS' &&
        (req.headers.cookie || req.get('X-ASTU-Session'))) {
      return res.status(403).json({ error: 'Browser session requests must be same-origin.' });
    }
    next();
  });
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', service: 'Digital Campus Notice and Event Aggregator API' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/announcements', announcementRoutes);
  app.use('/api/departments', departmentRoutes);
  app.use('/api/categories', categoryRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/engagement', engagement);
  app.use('/api/chat', chatRoutes);
  app.use('/api/activity', activityRoutes);

  app.use((err, req, res, next) => {
    console.error(err);
    res.status(err.status || 500).json({
      error: process.env.NODE_ENV === 'production' && (!err.status || err.status >= 500)
        ? 'Internal server error' : err.message || 'Internal server error',
    });
  });

  return app;
}
