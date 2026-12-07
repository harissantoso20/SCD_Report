import { handleGeminiRequest } from '../../api/_lib/geminiHandler.js';

export async function handler(event) {
  let parsedBody = {};
  try {
    parsedBody = event.body ? JSON.parse(event.body) : {};
  } catch {
    return {
      statusCode: 400,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      body: JSON.stringify({ success: false, error: 'Payload JSON tidak valid.' })
    };
  }

  const result = await handleGeminiRequest({
    method: event.httpMethod,
    headers: event.headers || {},
    body: parsedBody,
    env: process.env
  });

  return {
    statusCode: result.status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: JSON.stringify(result.body)
  };
}
