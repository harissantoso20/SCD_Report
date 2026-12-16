import { handleUsersRequest } from './_lib/usersHandler.js';

export default async function handler(req, res) {
  const result = await handleUsersRequest({
    method: req.method,
    headers: req.headers,
    body: typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}),
    env: process.env
  });

  res.setHeader('Cache-Control', 'no-store');
  res.status(result.status).json(result.body);
}
