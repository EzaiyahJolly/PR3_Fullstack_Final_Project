import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

let supabase = null;
let supabaseSetupError = '';

if (!url || !publishableKey) {
  supabaseSetupError = 'Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.local, then restart the Vite dev server.';
} else {
  try {
    supabase = createClient(url, publishableKey);
  } catch {
    supabaseSetupError = 'Check that VITE_SUPABASE_URL is a valid HTTP or HTTPS project URL, then restart the Vite dev server.';
  }
}

export { supabase, supabaseSetupError };
