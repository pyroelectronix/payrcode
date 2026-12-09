// Fill these two values from Supabase: Project Settings > API
//   SUPABASE_URL      = "Project URL"
//   SUPABASE_ANON_KEY = the "anon" (legacy) or "publishable" key
// These two values are PUBLIC by design (they ship to every browser); the database is
// protected by Row Level Security. NEVER put the "service_role" / "secret" key here.
window.FSI_CONFIG = {
  SUPABASE_URL: "https://YOUR-PROJECT-REF.supabase.co",
  SUPABASE_ANON_KEY: "YOUR-ANON-OR-PUBLISHABLE-KEY",
  APP_NAME: "FireSafe Inspector",
  IDLE_HOURS: 2            // automatic log-out after this many idle hours
};
