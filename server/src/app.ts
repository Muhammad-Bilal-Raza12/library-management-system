import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import swaggerUi from 'swagger-ui-express';
import { UserRole } from '@prisma/client';
import { env } from './config/env';
import { swaggerSpec } from './config/swagger';
import { csrfOriginCheck } from './middleware/csrf';
import { errorHandler } from './middleware/errorHandler';
import { authenticate } from './middleware/authenticate';
import { authorize } from './middleware/authorize';
import { sendError, sendSuccess } from './utils/response';
import authRoutes from './routes/auth.routes';
import meRoutes from './routes/me.routes';
import booksRoutes from './routes/books.routes';
import categoriesRoutes from './routes/categories.routes';
import loansRoutes from './routes/loans.routes';
import finesRoutes from './routes/fines.routes';
import reservationsRoutes from './routes/reservations.routes';
import notificationsRoutes from './routes/notifications.routes';
import membersRoutes from './routes/members.routes';
import reportsRoutes from './routes/reports.routes';
import adminRoutes from './routes/admin.routes';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
    }),
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        const normalized = origin.replace(/\/+$/, '');
        if (env.ALLOWED_ORIGINS_LIST.includes(normalized)) {
          return callback(null, true);
        }
        return callback(null, false);
      },
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  app.use(csrfOriginCheck);

  app.get('/api/health', (_req, res) => {
    sendSuccess(res, { status: 'ok', service: 'alder-oak-lms-api' });
  });

  app.get('/api/docs.json', (_req, res) => {
    res.json(swaggerSpec);
  });
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

  // Core resource routes
  app.use('/api/auth', authRoutes);
  app.use('/api/me', meRoutes);
  app.use('/api/books', booksRoutes);
  app.use('/api/categories', categoriesRoutes);
  app.use('/api/loans', loansRoutes);
  app.use('/api/fines', finesRoutes);
  app.use('/api/reservations', reservationsRoutes);
  app.use('/api/notifications', notificationsRoutes);
  app.use('/api/members', membersRoutes);
  app.use('/api/reports', reportsRoutes);
  app.use('/api', adminRoutes);

  // Role-gated verification probes
  app.get(
    '/api/staff/ping',
    authenticate,
    authorize(UserRole.librarian, UserRole.admin),
    (req, res) => {
      sendSuccess(res, { role: req.user!.role, access: 'staff' });
    },
  );
  app.get('/api/admin/ping', authenticate, authorize(UserRole.admin), (req, res) => {
    sendSuccess(res, { role: req.user!.role, access: 'admin' });
  });

  app.use('/api', (_req, res) => {
    sendError(res, 404, 'NOT_FOUND', 'The requested API endpoint does not exist.');
  });

  app.use(errorHandler);

  return app;
}
