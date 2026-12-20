import { NextResponse } from "next/server";
import { ZodError } from "zod";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";

/** Returns the signed-in user, or a 401 response to send straight back. */
export async function requireUser(
  sb: SupabaseClient<Database>,
): Promise<{ user: User } | { response: NextResponse }> {
  const { data, error } = await sb.auth.getUser();
  if (error || !data.user) {
    return { response: NextResponse.json({ error: "Not signed in" }, { status: 401 }) };
  }
  return { user: data.user };
}

/** Turns Zod validation and Postgres/Supabase errors into consistent JSON responses. */
export function fail(error: unknown): NextResponse {
  if (error instanceof ZodError) {
    return NextResponse.json(
      { error: "Validation failed", issues: error.flatten() },
      { status: 422 },
    );
  }
  const e = error as { code?: string; message?: string; details?: string } | null;
  switch (e?.code) {
    case "42501":
      return NextResponse.json({ error: "You do not have permission to do this" }, { status: 403 });
    case "23505":
      return NextResponse.json({ error: "This record already exists" }, { status: 409 });
    case "23503":
      return NextResponse.json({ error: "A referenced record does not exist" }, { status: 409 });
    case "23P01":
      return NextResponse.json({ error: "That time slot is already booked" }, { status: 409 });
    case "23514":
      return NextResponse.json(
        { error: e.message || "A database rule prevented this change" },
        { status: 422 },
      );
    case "PGRST116":
      return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  console.error(error);
  return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
}
