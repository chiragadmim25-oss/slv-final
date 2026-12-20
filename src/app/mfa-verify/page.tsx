"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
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

function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/dashboard?range=30";
  }
  return raw;
}

function MfaVerifyForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeNext(searchParams.get("next"));
  const [factorId, setFactorId] = React.useState<string | null>(null);
  const [verifyError, setVerifyError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const supabase = createClient();
    supabase.auth.mfa.listFactors().then(({ data }) => {
      const verified = data?.totp?.find((f) => f.status === "verified");
      if (!verified) {
        router.replace("/mfa-enroll");
        return;
      }
      setFactorId(verified.id);
    });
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
      setVerifyError("Invalid code. Please enter the current 6-digit code from your app.");
      return;
    }

    toast.success("Two-factor verification complete");
    router.replace(nextPath);
    router.refresh();
  };

  return (
    <AuthShell
      title="Two-factor verification"
      subtitle="Enter the 6-digit code from your authenticator app to continue."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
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
            Authenticator code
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

        <Button type="submit" className="w-full" disabled={isSubmitting || !factorId}>
          {isSubmitting ? "Verifying..." : "Verify"}
        </Button>

        <SignOutButton variant="ghost" className="w-full" />
      </form>
    </AuthShell>
  );
}

export default function MfaVerifyPage() {
  return (
    <React.Suspense fallback={<AuthShell title="Two-factor verification">Loading...</AuthShell>}>
      <MfaVerifyForm />
    </React.Suspense>
  );
}
