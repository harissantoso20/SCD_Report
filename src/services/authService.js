import { supabase } from '../lib/supabaseClient';

const LEGACY_LOCAL_SESSION_KEY = 'scd_custom_session';

export const authService = {
  initializeAuth: (onSessionChange) => {
    // Clean up any legacy client-side fallback session for security
    try {
      localStorage.removeItem(LEGACY_LOCAL_SESSION_KEY);
    } catch {
      // Ignore storage errors
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      onSessionChange(session);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      onSessionChange(session);
    });

    return subscription;
  },

  login: async (email, password) => {
    const trimmedEmail = (email || '').trim().toLowerCase();
    const { data, error } = await supabase.auth.signInWithPassword({
      email: trimmedEmail,
      password
    });

    if (!error && data?.session) {
      try {
        localStorage.removeItem(LEGACY_LOCAL_SESSION_KEY);
      } catch {
        // Ignore
      }
    }

    return { data, error };
  },

  logout: async () => {
    try {
      localStorage.removeItem(LEGACY_LOCAL_SESSION_KEY);
    } catch {
      // Ignore
    }
    await supabase.auth.signOut();
  }
};
