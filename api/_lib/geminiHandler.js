import { GoogleGenerativeAI } from '@google/generative-ai';
import { verifySupabaseUser } from './auth.js';

const RETIRED_MODELS = new Set([
  'gemini-2.0-flash',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
  'gemini-3.6-flash',
  'gemini-3.7-flash'
]);

const ALLOWED_MODELS = [
  'gemini-flash-latest',
  'gemini-3.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-flash-lite-latest',
  'gemini-3.8-flash'
];

const MAX_PROMPT_LENGTH = 60000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Shared server-side handler for `/api/gemini`.
 * Keeps `GEMINI_API_KEY` strictly on the server (never bundled into client JS).
 */
export async function handleGeminiRequest({ method, headers, body, env = process.env }) {
  if (method !== 'POST') {
    return {
      status: 405,
      body: { success: false, error: 'Method tidak diizinkan. Gunakan POST.' }
    };
  }

  // 1. Verify authenticated MORA SCD session
  const auth = await verifySupabaseUser(headers, env);
  if (!auth.ok) {
    return {
      status: auth.status,
      body: { success: false, error: auth.error }
    };
  }

  // 2. Read server-only Gemini API key
  const apiKey = (env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return {
      status: 500,
      body: {
        success: false,
        error: 'API Key Gemini belum dikonfigurasi di server. Tambahkan variabel environment GEMINI_API_KEY (tanpa awalan VITE_).'
      }
    };
  }

  // 3. Validate input payload
  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt) {
    return {
      status: 400,
      body: { success: false, error: 'Prompt tidak boleh kosong.' }
    };
  }
  if (prompt.length > MAX_PROMPT_LENGTH) {
    return {
      status: 413,
      body: { success: false, error: 'Ukuran prompt melebihi batas maksimum server.' }
    };
  }

  const envModel = (env.GEMINI_MODEL || '').trim();
  const defaultModel = envModel && !RETIRED_MODELS.has(envModel) ? envModel : 'gemini-flash-latest';

  const requestedModel = typeof body?.preferredModel === 'string' ? body.preferredModel.trim() : '';
  const safeRequestedModel =
    requestedModel && !RETIRED_MODELS.has(requestedModel) && ALLOWED_MODELS.includes(requestedModel)
      ? requestedModel
      : defaultModel;

  const candidateModels = [
    safeRequestedModel,
    defaultModel,
    ...ALLOWED_MODELS
  ].filter((m, idx, arr) => m && arr.indexOf(m) === idx && !RETIRED_MODELS.has(m));

  const genAI = new GoogleGenerativeAI(apiKey);
  let lastError = null;

  for (const modelName of candidateModels) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const model = genAI.getGenerativeModel({ model: modelName });
        const result = await model.generateContent(prompt);
        const response = await result.response;
        const responseText = response.text();

        if (responseText && responseText.trim()) {
          return {
            status: 200,
            body: {
              success: true,
              text: responseText,
              model: modelName
            }
          };
        }
      } catch (error) {
        lastError = error;
        const errMsg = error?.message || '';
        const isTemporary =
          errMsg.includes('429') ||
          errMsg.includes('503') ||
          errMsg.includes('high demand') ||
          errMsg.includes('RESOURCE_EXHAUSTED') ||
          errMsg.includes('Quota exceeded');

        if (isTemporary && attempt === 1) {
          await sleep(1500);
          continue;
        }
        break;
      }
    }
  }

  // Never echo raw API keys or sensitive internals to client
  const rawMsg = (lastError?.message || '').replace(/key=[^&\s]+/gi, 'key=***');

  if (rawMsg.includes('API_KEY_SERVICE_BLOCKED') || rawMsg.includes('blocked')) {
    return {
      status: 502,
      body: {
        success: false,
        error: 'API Key Gemini di server terblokir. Admin perlu mengganti GEMINI_API_KEY pada pengaturan environment server.'
      }
    };
  }

  if (rawMsg.includes('API key not valid') || rawMsg.includes('PERMISSION_DENIED')) {
    return {
      status: 502,
      body: {
        success: false,
        error: 'Kunci API Gemini pada server tidak valid atau ditolak (403). Periksa GEMINI_API_KEY di environment server.'
      }
    };
  }

  if (rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('Quota exceeded')) {
    return {
      status: 429,
      body: {
        success: false,
        error: 'Batas kuota permintaan AI tercapai (429). Silakan tunggu sekitar 1 menit lalu klik "Coba Lagi".'
      }
    };
  }

  if (rawMsg.includes('503') || rawMsg.includes('high demand')) {
    return {
      status: 503,
      body: {
        success: false,
        error: 'Server AI sedang sibuk (503). Silakan klik "Coba Lagi" dalam beberapa detik.'
      }
    };
  }

  if (rawMsg.includes('BILLING_DISABLED') || rawMsg.includes('billing')) {
    return {
      status: 502,
      body: {
        success: false,
        error: 'Billing project AI tersuspensi. Periksa konfigurasi GEMINI_API_KEY di server.'
      }
    };
  }

  return {
    status: 502,
    body: {
      success: false,
      error: 'Gagal menghubungi layanan Gemini AI dari server. Silakan coba lagi.'
    }
  };
}
