// In place of src/services/config.ts: the demo has no address to connect to. backend.js answers on this page's own origin.
export const SUPABASE_URL = typeof location === "undefined" ? "https://demo.invalid" : location.origin;
export const SUPABASE_KEY = "demo";
export const CONFIG_ERROR = "";
export const CF_BEACON_TOKEN = "";
export const supabaseConfigured = () => true;
