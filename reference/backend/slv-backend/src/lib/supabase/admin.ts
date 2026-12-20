import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Service role client: bypasses row level security.
 * Use ONLY in server code that has validated its input, e.g. the public enquiry form.
 */
export function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
