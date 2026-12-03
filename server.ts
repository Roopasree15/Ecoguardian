import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import { connectDatabase } from './server/store.ts';
import {
  ensureCampaignBaselineData,
  ensureScorecardHistoricalSeries,
  seedIfEmpty,
} from './server/seed.ts';
import { createApiRouter } from './server/routes.ts';
import { sanitizeRequestInputs, securityHeaders } from './server/security.ts';

const PORT = 3000;

async function startServer() {
  await connectDatabase();
  await seedIfEmpty();
  await ensureScorecardHistoricalSeries();
  await ensureCampaignBaselineData();

  const app = express();
  app.disable('x-powered-by');

  // Apply HTTP security headers across all responses
  app.use(securityHeaders);

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // Handle malformed JSON payloads cleanly without leaking stack traces
  app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Malformed JSON request payload.' });
      return;
    }
    next(err);
  });

  // Apply NoSQL operator blocking & XSS input sanitization on API routes
  app.use('/api', sanitizeRequestInputs);

  // Serve uploaded environmental photographs safely with nosniff
  const uploadsPath = path.join(process.cwd(), 'uploads');
  if (!fs.existsSync(uploadsPath)) {
    fs.mkdirSync(uploadsPath, { recursive: true });
  }
  app.use(
    '/uploads',
    express.static(uploadsPath, {
      dotfiles: 'deny',
      index: false,
    })
  );

  // Mount REST APIs
  app.use('/api', createApiRouter());

  // Rewrite legacy .html page requests to SPA entry so all 12 preserved page routes work directly
  const htmlRoutes = [
    '/index.html',
    '/about.html',
    '/portal.html',
    '/login.html',
    '/report.html',
    '/ai-detection.html',
    '/map.html',
    '/dashboard.html',
    '/risk-analysis.html',
    '/zone-scorecard.html',
    '/campaigns.html',
    '/alerts.html',
    '/track.html',
    '/admin.html',
    '/assistant.html',
  ];

  const isProd =
    process.env.NODE_ENV === 'production' ||
    (fs.existsSync(path.join(process.cwd(), 'dist', 'index.html')) &&
      process.env.npm_lifecycle_event === 'start');

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.get(htmlRoutes, (req, _res, next) => {
      req.url = '/';
      next();
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.join(process.cwd(), 'dist');
    const assetsImgDir = path.join(process.cwd(), 'src', 'assets', 'images');
    if (fs.existsSync(assetsImgDir)) {
      app.use('/src/assets/images', express.static(assetsImgDir));
    }
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[EcoGuardian Server] Listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[EcoGuardian Server] Startup failed:', err);
  process.exit(1);
});
