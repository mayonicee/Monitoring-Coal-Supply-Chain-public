import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
// @ts-ignore — file JS biasa (juga dipakai sebagai Vercel function), tanpa deklarasi tipe.
import xlsxHandler from './api/xlsx.js';
// @ts-ignore — idem.
import clickupHandler from './api/clickup.js';
import waWebhookHandler from './api/wa-webhook';

// Google menolak fetch lintas-situs dari browser (403 untuk `Sec-Fetch-Site: cross-site`),
// jadi file diambil lewat path same-origin /api/xlsx. Handler yang sama dipakai di Vercel
// (function api/xlsx.js) dan di sini (middleware dev), jadi perilakunya identik.
// /api/clickup sama polanya; token ClickUp_API dari .env dimuat ke process.env (hanya server).
export default defineConfig(({ mode }) => {
  Object.assign(process.env, loadEnv(mode, process.cwd(), ''));
  return {
    plugins: [
      react(),
      {
        name: 'api-dev',
        configureServer(server) {
          server.middlewares.use('/api/xlsx', (req, res) => {
            xlsxHandler(req, res);
          });
          server.middlewares.use('/api/clickup', (req, res) => {
            clickupHandler(req, res);
          });
          // Bot WhatsApp: saat dev bisa diuji dengan ngrok → http://localhost:5173/api/wa-webhook
          server.middlewares.use('/api/wa-webhook', (req, res) => {
            waWebhookHandler(req, res);
          });
        },
      },
    ],
    build: {
      rollupOptions: {
        output: { manualChunks: { xlsx: ['xlsx'], recharts: ['recharts'] } },
      },
      chunkSizeWarningLimit: 600,
    },
  };
});
