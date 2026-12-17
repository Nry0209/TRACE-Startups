import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import startupsRouter from './routes/startups.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..', '..');

// Load .env from project root or backend folder
dotenv.config({ path: path.join(PROJECT_ROOT, '.env') });
dotenv.config({ path: path.join(PROJECT_ROOT, 'backend', '.env') });

export function createApp() {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );
  app.use(cors());
  app.use(express.json());

  // Serve local startup logo files from /public/logos
  const logosDir = path.join(PROJECT_ROOT, 'public', 'logos');
  app.use('/logos', express.static(logosDir, { maxAge: '1h' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'trace-startups-api' });
  });

  app.use('/api/startups', startupsRouter);

  // Serve built React frontend in production if present
  const frontendDist = path.join(PROJECT_ROOT, 'frontend', 'dist');
  if (fs.existsSync(frontendDist)) {
    app.use(express.static(frontendDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/logos/')) {
        return next();
      }
      res.sendFile(path.join(frontendDist, 'index.html'));
    });
  }

  app.use((err, _req, res, _next) => {
    console.error('[server] Error:', err);
    res.status(500).json({
      error: 'Unable to load startup directory data.',
    });
  });

  return app;
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const port = Number(process.env.PORT) || 4000;
  const app = createApp();
  app.listen(port, () => {
    console.log(`TRACE Startups API listening on http://localhost:${port}`);
  });
}
