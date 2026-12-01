import { createClient } from '@supabase/supabase-js';
import { publicSupabaseKey, publicSupabaseUrl } from './supabasePublicConfig';

const configuredUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const configuredKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
const hasOverride = Boolean(configuredUrl && configuredKey);

export const supabase = createClient(
  hasOverride ? configuredUrl : publicSupabaseUrl,
  hasOverride ? configuredKey : publicSupabaseKey,
);
