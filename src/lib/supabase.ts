import { createClient } from "@supabase/supabase-js";

/**
 * Configuração do Supabase via variáveis de ambiente (VITE_SUPABASE_URL e
 * VITE_SUPABASE_ANON_KEY), para separar desenvolvimento, homologação e
 * produção. Sem elas, usa o projeto de produção (comportamento anterior).
 * A chave "anon" é pública por natureza; a proteção dos dados vem do RLS.
 */
const PROD_SUPABASE_URL = "https://ffqwhjmvpjyyynhsmtje.supabase.co";
const PROD_SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZmcXdoam12cGp5eXluaHNtdGplIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzI0ODgyNTAsImV4cCI6MjA4ODA2NDI1MH0._e7eU4FtcqTgT-uWH41wzE99qIUQvHcbzZf8A5yIfRE";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || PROD_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || PROD_SUPABASE_ANON_KEY;

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});