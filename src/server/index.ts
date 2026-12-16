import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createApp } from './app.js';
import { EcommerceStore } from './store.js';

const PORT = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer(): Promise<void> {
  const rootDir = process.cwd();
  const dbPath = path.resolve(rootDir, 'data/store-db.json');
  const store = new EcommerceStore({ persistencePath: dbPath });
  const { app } = createApp(store);
  const distClientDir = path.resolve(rootDir, 'dist/client');

  if (isProduction && fs.existsSync(distClientDir)) {
    app.use(express.static(distClientDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distClientDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, () => {
    console.log(`SepetLab v3.0 sunucusu çalışıyor: http://localhost:${PORT}`);
  });
}

startServer().catch((error) => {
  console.error('Sunucu başlatılamadı:', error);
  process.exit(1);
});
