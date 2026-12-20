/**
 * Development-only script: creates one test user per SLV Properties role.
 * Requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local (or env).
 *
 * Usage:
 *   node scripts/create-dev-users.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { generateTotp } from "./totp.mjs";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvLocal();

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY || SERVICE_ROLE_KEY === "YOUR_SERVICE_ROLE_KEY") {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local / environment.",
  );
  process.exit(1);
}

const DEV_PASSWORD = process.env.DEV_TEST_PASSWORD || "SlvDev@2026!";

const DEV_USERS = [
  {
    email: "superadmin@slv-dev.local",
    fullName: "Chirag MV (Dev Super Admin)",
    jobTitle: "Super admin",
    roleName: "Super admin",
    phone: "+919800000101",
    enrollMfa: true,
  },
  {
    email: "admin@slv-dev.local",
    fullName: "Asha Rao (Dev Admin)",
    jobTitle: "Admin",
    roleName: "Admin",
    phone: "+919800000102",
    enrollMfa: true,
  },
  {
    email: "sales@slv-dev.local",
    fullName: "Rohan Sharma (Dev Sales Manager)",
    jobTitle: "Sales manager",
    roleName: "Sales manager",
    phone: "+919800000103",
    enrollMfa: false,
  },
  {
    email: "property@slv-dev.local",
    fullName: "Meera Nair (Dev Property Manager)",
    jobTitle: "Property manager",
    roleName: "Property manager",
    phone: "+919800000104",
    enrollMfa: false,
  },
  {
    email: "agent@slv-dev.local",
    fullName: "Karthik Gowda (Dev Field Agent)",
    jobTitle: "Field agent",
    roleName: "Field agent",
    phone: "+919800000105",
    enrollMfa: false,
  },
];

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { data: roles, error: rolesError } = await admin.from("roles").select("id, name");
if (rolesError || !roles) {
  console.error("Failed to fetch roles:", rolesError?.message);
  process.exit(1);
}
const roleMap = new Map(roles.map((r) => [r.name, r.id]));

const { data: existingList, error: listError } = await admin.auth.admin.listUsers({ perPage: 1000 });
if (listError) {
  console.error("Failed to list auth users:", listError.message);
  process.exit(1);
}
const existingByEmail = new Map(
  (existingList?.users ?? []).map((u) => [u.email?.toLowerCase(), u]),
);

const mfaSecrets = {};

for (const spec of DEV_USERS) {
  const roleId = roleMap.get(spec.roleName);
  if (!roleId) {
    console.error(`Role "${spec.roleName}" not found in public.roles. Did you run supabase/seed.sql?`);
    process.exit(1);
  }

  let userId;
  const existing = existingByEmail.get(spec.email.toLowerCase());
  if (existing) {
    userId = existing.id;
    const { error: updateAuthErr } = await admin.auth.admin.updateUserById(userId, {
      password: DEV_PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: spec.fullName },
    });
    if (updateAuthErr) {
      console.error(`Failed updating auth user ${spec.email}:`, updateAuthErr.message);
      process.exit(1);
    }
  } else {
    const { data: created, error: createErr } = await admin.auth.admin.createUser({
      email: spec.email,
      password: DEV_PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: spec.fullName },
    });
    if (createErr || !created.user) {
      console.error(`Failed creating auth user ${spec.email}:`, createErr?.message);
      process.exit(1);
    }
    userId = created.user.id;
  }

  const { error: profileErr } = await admin
    .from("profiles")
    .update({
      full_name: spec.fullName,
      email: spec.email,
      phone: spec.phone,
      job_title: spec.jobTitle,
      role_id: roleId,
      status: "active",
    })
    .eq("id", userId);

  if (profileErr) {
    console.error(`Failed updating profile for ${spec.email}:`, profileErr.message);
    process.exit(1);
  }

  // Optionally enroll deterministic TOTP for admin roles so automated Playwright tests can verify MFA
  if (spec.enrollMfa && ANON_KEY) {
    const { data: factors } = await admin.auth.admin.mfa.listFactors({ userId });
    for (const f of factors?.factors ?? []) {
      await admin.auth.admin.mfa.deleteFactor({ id: f.id, userId });
    }

    const userClient = createClient(SUPABASE_URL, ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error: signInErr } = await userClient.auth.signInWithPassword({
      email: spec.email,
      password: DEV_PASSWORD,
    });
    if (!signInErr) {
      const { data: enrolled, error: enrollErr } = await userClient.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "SLV Dev TOTP",
      });
      if (!enrollErr && enrolled) {
        const code = generateTotp(enrolled.totp.secret);
        const { error: verifyErr } = await userClient.auth.mfa.challengeAndVerify({
          factorId: enrolled.id,
          code,
        });
        if (!verifyErr) {
          mfaSecrets[spec.email] = enrolled.totp.secret;
        }
      }
    }
  }

  console.log(`Ready: ${spec.roleName.padEnd(18)} ${spec.email}`);
}

if (Object.keys(mfaSecrets).length > 0) {
  const outPath = path.join(process.cwd(), ".env.test.local");
  const lines = [
    "# Auto-generated by scripts/create-dev-users.mjs (dev/test only, gitignored)",
    `DEV_TEST_PASSWORD=${DEV_PASSWORD}`,
    `DEV_SUPERADMIN_TOTP_SECRET=${mfaSecrets["superadmin@slv-dev.local"] ?? ""}`,
    `DEV_ADMIN_TOTP_SECRET=${mfaSecrets["admin@slv-dev.local"] ?? ""}`,
  ];
  fs.writeFileSync(outPath, `${lines.join("\n")}\n`, "utf8");
  console.log("Wrote .env.test.local with dev TOTP secrets for Playwright MFA tests.");
}
