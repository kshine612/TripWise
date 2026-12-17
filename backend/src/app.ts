import express, { type ErrorRequestHandler } from 'express';
import cors from 'cors';
import swaggerUi from 'swagger-ui-express';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { config } from './core/config';
import { AppError } from './core/exceptions';
import { securityHeaders } from './core/security';
import { openapi } from './openapi';
import { requireAuth } from './core/auth';
import { account, auth } from './modules/auth/routes';
import { users } from './modules/users/routes';
import { preferences } from './modules/preferences/routes';
import { trips } from './modules/trips/routes';
import { groups } from './modules/groups/routes';
import { locations } from './modules/locations/routes';
import { hotels } from './modules/hotels/routes';
import { activities } from './modules/activities/routes';
import { theatres } from './modules/theatres/routes';
import { restaurants } from './modules/restaurants/routes';
import { transport } from './modules/transport/routes';
import { itinerary } from './modules/itinerary/routes';
import { recommendations } from './modules/recommendations/routes';
import { simulations } from './modules/simulations/routes';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1); // behind Render's proxy: real client address for sign-in throttling, https detection
  app.use(securityHeaders, cors({ origin: config.corsOrigin, credentials: true }), express.json({ limit: '200kb' }));
  app.get('/health', (_req, res) => { res.json({ ok: true }); });
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(openapi));
  // Public: sign-in and the demo catalog. Everything after requireAuth needs a signed-in user.
  app.use('/api/v1', auth, locations, hotels, activities, theatres, restaurants, requireAuth, account, users, preferences, trips, groups, transport, itinerary, recommendations, simulations);
  app.use('/api', (_req, res) => { res.status(404).json({ error: 'Unknown endpoint' }); });
  // In production the built React app is served from the same process.
  const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../frontend/dist');
  if (existsSync(dist)) {
    app.use(express.static(dist));
    app.use((req, res, next) => { if (req.method === 'GET') res.sendFile(path.join(dist, 'index.html')); else next(); });
  }
  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    const status = err instanceof AppError ? err.status : (err as { status?: number }).status ?? 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? 'Internal server error' : err.message, details: (err as AppError).details });
  };
  app.use(onError);
  return app;
}
