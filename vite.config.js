import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import pkg from './package.json'
import { handleGeminiRequest } from './api/_lib/geminiHandler.js'
import { handleUploadEvidenceRequest } from './api/_lib/uploadHandler.js'
import { handleUsersRequest } from './api/_lib/usersHandler.js'

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function localApiProxyPlugin(mode) {
  const getFreshEnv = () => ({ ...process.env, ...loadEnv(mode, process.cwd(), '') });

  const attachMiddleware = (middlewares) => {
    middlewares.use('/api/gemini', async (req, res) => {
      try {
        const body = req.method === 'POST' ? await readJsonBody(req) : {};
        const result = await handleGeminiRequest({
          method: req.method,
          headers: req.headers,
          body,
          env: getFreshEnv()
        });
        res.statusCode = result.status;
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify(result.body));
      } catch (err) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: false, error: 'Permintaan tidak valid.' }));
      }
    });

    middlewares.use('/api/upload-evidence', async (req, res) => {
      try {
        const body = req.method === 'POST' ? await readJsonBody(req) : {};
        const result = await handleUploadEvidenceRequest({
          method: req.method,
          headers: req.headers,
          body,
          env: getFreshEnv()
        });
        res.statusCode = result.status;
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify(result.body));
      } catch (err) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: false, error: 'Permintaan unggah tidak valid.' }));
      }
    });

    middlewares.use('/api/users', async (req, res) => {
      try {
        const body = req.method === 'POST' ? await readJsonBody(req) : {};
        const result = await handleUsersRequest({
          method: req.method,
          headers: req.headers,
          body,
          env: getFreshEnv()
        });
        res.statusCode = result.status;
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify(result.body));
      } catch (err) {
        res.statusCode = 400;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ success: false, error: 'Permintaan kelola akun tidak valid.' }));
      }
    });
  };

  return {
    name: 'mora-local-api-proxy',
    configureServer(server) {
      attachMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares);
    }
  };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  return {
    plugins: [react(), tailwindcss(), localApiProxyPlugin(mode)],
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
    }
  };
})
