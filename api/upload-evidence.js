import { handleUploadEvidenceRequest } from './_lib/uploadHandler.js';

export default async function handler(req, res) {
  const result = await handleUploadEvidenceRequest({
    method: req.method,
    headers: req.headers,
    body: typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}),
    env: process.env
  });

  res.setHeader('Cache-Control', 'no-store');
  res.status(result.status).json(result.body);
}
