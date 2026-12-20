"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { mfaCodeSchema, type MfaCodeInput } from "@/lib/validators/auth";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { toast } from "@/components/ui/toast";

export default function MfaEnrollPage() {
  const router = useRouter();
  const [factorId, setFactorId] = React.useState<string | null>(null);
  const [qrCode, setQrCode] = React.useState<string | null>(null);
  const [secret, setSecret] = React.useState<string | null>(null);
  const [initError, setInitError] = React.useState<string | null>(null);
  const [verifyError, setVerifyError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;

    async function startEnroll() {
      const supabase = createClient();
      const { data: factors } = await supabase.auth.mfa.listFactors();

      const verified = factors?.totp?.find((f) => f.status === "verified");
      if (verified) {
        router.replace("/dashboard?range=30");
        return;
      }

      // Clean up any stale unverified TOTP factors so re-enrollment works cleanly
      const unverified =
        factors?.all?.filter((f) => f.factor_type === "totp" && f.status === "unverified") ?? [];
      for (const f of unverified) {
        await supabase.auth.mfa.unenroll({ factorId: f.id });
      }

      const { data, error } = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: "SLV Authenticator",
      });

      if (cancelled) return;
      if (error || !data) {
        setInitError(error?.message ?? "Could not start two-factor setup.");
        return;
      }

      setFactorId(data.id);
      setQrCode(data.totp.qr_code);
      setSecret(data.totp.secret);
    }

    void startEnroll();
    return () => {
      cancelled = true;
    };
  }, [router]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<MfaCodeInput>({
    resolver: zodResolver(mfaCodeSchema),
    defaultValues: { code: "" },
  });

  const onSubmit = async (values: MfaCodeInput) => {
    if (!factorId) return;
    setVerifyError(null);
    const supabase = createClient();

    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId,
      code: values.code,
    });

    if (error) {
      setVerifyError("Invalid verification code. Please check your authenticator app and try again.");
      return;
    }

    toast.success("Two-factor authentication enabled");
    router.replace("/dashboard?range=30");
    router.refresh();
  };

  return (
    <AuthShell
      title="Set up two-factor authentication"
      subtitle="Admin accounts require an authenticator app (Google Authenticator, 1Password, or Authy) before accessing the workspace."
    >
      {initError ? (
        <div className="space-y-4">
          <div
            role="alert"
            className="border-status-red-border bg-status-red-bg text-status-red-text rounded-[12px] border px-3.5 py-2.5 text-xs font-medium"
          >
            {initError}
          </div>
          <SignOutButton className="w-full" />
        </div>
      ) : !factorId ? (
        <p className="text-slv-text-muted text-center text-sm">Preparing authenticator QR code...</p>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="flex flex-col items-center gap-3 rounded-[16px] border border-[#d9def4] bg-white/90 p-4">
            {qrCode ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qrCode}
                alt="Scan this QR code with your authenticator app"
                className="h-44 w-44 rounded-[12px] border border-[#e3e6f6] bg-white p-2"
              />
            ) : null}
            {secret ? (
              <div className="w-full text-center">
                <p className="text-slv-text-muted text-[11px] font-medium">
                  Or enter this setup key manually:
                </p>
                <code
                  data-testid="mfa-secret"
                  className="text-slv-text mt-1 inline-block rounded-[8px] bg-[#eef0fb] px-2.5 py-1 font-mono text-xs select-all"
                >
                  {secret}
                </code>
              </div>
            ) : null}
          </div>

          {verifyError ? (
            <div
              role="alert"
              className="border-status-red-border bg-status-red-bg text-status-red-text rounded-[12px] border px-3.5 py-2.5 text-xs font-medium"
            >
              {verifyError}
            </div>
          ) : null}

          <div>
            <label htmlFor="code" className="text-slv-text mb-1.5 block text-xs font-semibold">
              6-digit verification code
            </label>
            <div className="relative">
              <ShieldCheck
                className="text-slv-text-muted pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2"
                aria-hidden="true"
              />
              <Input
                id="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="123456"
                className="pl-10 tracking-[0.2em]"
                aria-invalid={Boolean(errors.code)}
                {...register("code")}
              />
            </div>
            {errors.code ? (
              <p className="text-status-red-text mt-1 text-xs">{errors.code.message}</p>
            ) : null}
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "Verifying..." : "Verify & continue"}
          </Button>

          <SignOutButton variant="ghost" className="w-full" />
        </form>
      )}
    </AuthShell>
  );
}
