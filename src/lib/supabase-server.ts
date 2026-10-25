import { createClient } from "@supabase/supabase-js";
import { timingSafeEqual } from "node:crypto";

// Service-role client: bypasses RLS. Only import from route handlers.
export function serverSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase server env missing");
  return createClient(url, key, { auth: { persistSession: false } });
}

export function isAdmin(req: Request) {
  // Trimmed: a stray space pasted into the host's env settings must not lock the admin out
  // (HTTP strips it from the header side anyway).
  const expected = process.env.ADMIN_PASSWORD?.trim();
  const given = req.headers.get("x-admin-password");
  if (!expected || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
