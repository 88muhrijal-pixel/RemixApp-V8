import fs from 'fs';
import http from 'http';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProduction =
  process.env.NODE_ENV === 'production' || process.argv.includes('--prod');
const distDir = path.join(__dirname, 'dist');
const distIndexPath = path.join(distDir, 'index.html');
const PORT = isProduction ? Number(process.env.PORT) || 8080 : Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json());

  // REST API Endpoints
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString(), app: 'InventaApp API' });
  });

  app.get('/api/docs', (_req, res) => {
    res.json({
      title: 'InventaApp REST API',
      version: '1.0.0',
      endpoints: [
        { path: '/api/health', method: 'GET', description: 'Check system health status' },
        { path: '/api/docs', method: 'GET', description: 'API documentation' },
        { path: '/api/info', method: 'GET', description: 'Application metadata and status' },
      ],
    });
  });

  app.get('/api/info', (_req, res) => {
    res.json({
      name: 'InventaApp',
      description: 'Sistem Manajemen Inventaris & Audit Aset',
      environment: isProduction ? 'production' : 'development',
      cloudDatabase: 'Firebase Firestore',
      authProvider: 'Firebase Authentication & Google Workspace OAuth',
    });
  });

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  if (isProduction && fs.existsSync(distIndexPath)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(distIndexPath);
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Inventa Server running on http://localhost:${PORT} (${isProduction ? 'Production' : 'Development'})`,
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
