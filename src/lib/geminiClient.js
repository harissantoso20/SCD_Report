import { supabase } from './supabaseClient';

/**
 * Default Gemini model identifier (non-secret).
 * Actual API key and model invocation run strictly on the server via `/api/gemini`.
 */
export const DEFAULT_GEMINI_MODEL = 'gemini-flash-latest';

// In-memory cache fallback
const memoryCache = new Map();

// Cache TTL: 24 hours
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * Generate a short deterministic hash for cache key
 */
function hashPrompt(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

/**
 * Retrieve cached response from localStorage or memory
 */
function getFromCache(cacheKey) {
  if (memoryCache.has(cacheKey)) {
    const entry = memoryCache.get(cacheKey);
    if (Date.now() - entry.timestamp < CACHE_TTL_MS) {
      return entry.text;
    }
    memoryCache.delete(cacheKey);
  }

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const raw = localStorage.getItem(`mora_ai_${cacheKey}`);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Date.now() - parsed.timestamp < CACHE_TTL_MS) {
          memoryCache.set(cacheKey, parsed);
          return parsed.text;
        }
        localStorage.removeItem(`mora_ai_${cacheKey}`);
      }
    } catch {
      // Ignore localStorage read errors
    }
  }

  return null;
}

/**
 * Save response to localStorage and memory cache
 */
function saveToCache(cacheKey, text) {
  const entry = { text, timestamp: Date.now() };
  memoryCache.set(cacheKey, entry);

  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.setItem(`mora_ai_${cacheKey}`, JSON.stringify(entry));
    } catch {
      // If storage is full, continue gracefully
    }
  }
}

/**
 * Clear all stored AI caches (and purge any legacy client-side key if present)
 */
export function clearAiCache() {
  memoryCache.clear();
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.removeItem('mora_custom_gemini_api_key');
      const keysToRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('mora_ai_')) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => localStorage.removeItem(k));
    } catch {
      // Ignore
    }
  }
}

/**
 * Core text generation routed securely through `/api/gemini` server proxy.
 * Uses the logged-in user's Supabase JWT for authorization; no Gemini API key exists in browser code.
 *
 * @param {string} prompt - Prompt sent to Gemini
 * @param {string} preferredModel - Preferred model name
 * @param {boolean} bypassCache - If true, bypasses cache and forces API call
 * @returns {Promise<string>} - Generated text response
 */
export const generateText = async (
  prompt,
  preferredModel = DEFAULT_GEMINI_MODEL,
  bypassCache = false
) => {
  if (!prompt || !prompt.trim()) {
    throw new Error('Prompt analisis tidak boleh kosong.');
  }

  const promptHash = hashPrompt(prompt);
  const cacheKey = `${preferredModel}_${promptHash}`;

  if (!bypassCache) {
    const cached = getFromCache(cacheKey);
    if (cached) {
      return cached;
    }
  }

  // Purge legacy localStorage API key if any user had it stored previously
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      localStorage.removeItem('mora_custom_gemini_api_key');
    } catch {
      // Ignore
    }
  }

  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData?.session?.access_token;

  if (!accessToken) {
    throw new Error('Sesi login tidak ditemukan. Silakan login kembali untuk menggunakan fitur AI.');
  }

  const response = await fetch('/api/gemini', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${accessToken}`
    },
    body: JSON.stringify({
      prompt,
      preferredModel
    })
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    throw new Error(`Layanan AI server tidak merespons dengan format valid (HTTP ${response.status}).`);
  }

  if (!response.ok || !data?.success || !data?.text) {
    throw new Error(data?.error || `Gagal menghubungi layanan Gemini AI (HTTP ${response.status}).`);
  }

  saveToCache(cacheKey, data.text);
  return data.text;
};
