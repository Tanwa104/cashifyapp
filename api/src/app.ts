import crypto from 'crypto';
import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env';
import { VADODARA_PINCODES } from './config/vadodara';
import { csrfProtection } from './middleware/csrf';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import authRoutes from './routes/auth';
import leadsRoutes from './routes/leads';
import consultQueueRoutes from './routes/consultQueue';
import pickupsRoutes from './routes/pickups';
import inspectionsRoutes from './routes/inspections';
import inventoryRoutes from './routes/inventory';
import teamRoutes from './routes/team';
import adminRoutes from './routes/admin';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use((req, _res, next) => {
    req.requestId = crypto.randomUUID();
    next();
  });

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          callback(null, true);
          return;
        }
        if (env.corsOriginsList.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('Not allowed by CORS'));
      },
      credentials: true,
    }),
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(csrfProtection);

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'vadodara-buyback-api' });
  });

  const v1 = express.Router();
  v1.get('/vadodara-pincodes', (_req, res) => {
    res.json({ pincodes: VADODARA_PINCODES });
  });

  v1.use('/auth', authRoutes);
  v1.use('/leads', leadsRoutes);
  v1.use('/consult-queue', consultQueueRoutes);
  v1.use('/pickups', pickupsRoutes);
  v1.use('/inspections', inspectionsRoutes);
  v1.use('/inventory', inventoryRoutes);
  v1.use('/team', teamRoutes);
  v1.use('/admin', adminRoutes);

  app.use(env.API_PREFIX, v1);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
