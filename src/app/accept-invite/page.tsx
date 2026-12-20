"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Lock } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { setPasswordSchema, type SetPasswordInput } from "@/lib/validators/auth";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";

export default function AcceptInvitePage() {
  const router = useRouter();
  const [checkingSession, setCheckingSession] = React.useState(true);
  const [hasSession, setHasSession] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const supabase = createClient();
    supabase.auth.getSession().then(({ data }) => {
      setHasSession(Boolean(data.session));
      setCheckingSession(false);
    });
  }, []);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SetPasswordInput>({
    resolver: zodResolver(setPasswordSchema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const onSubmit = async (values: SetPasswordInput) => {
    setFormError(null);
    const supabase = createClient();

    const { error } = await supabase.auth.updateUser({
      password: values.password,
    });

    if (error) {
      setFormError(error.message);
      return;
    }

    toast.success("Password saved. Taking you to your workspace.");
    router.replace("/dashboard?range=30");
    router.refresh();
  };

  return (
    <AuthShell
      title="Set your password"
      subtitle="Create a strong password (at least 8 characters) to activate your SLV Properties account."
    >
      {checkingSession ? (
        <p className="text-slv-text-muted text-center text-sm">Verifying your invite link...</p>
      ) : !hasSession ? (
        <div className="space-y-4 text-center">
          <div
            role="alert"
            className="border-status-amber-border bg-status-amber-bg text-status-amber-text rounded-[12px] border px-3.5 py-3 text-xs font-medium"
          >
            This invite or reset link has expired or is missing a valid session. Request a new
            password reset link or ask an administrator to re-invite you.
          </div>
          <Button variant="secondary" asChild className="w-full">
            <Link href="/login">Go to sign in</Link>
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {formError ? (
            <div
              role="alert"
              className="border-status-red-border bg-status-red-bg text-status-red-text rounded-[12px] border px-3.5 py-2.5 text-xs font-medium"
            >
              {formError}
            </div>
          ) : null}

          <div>
            <label htmlFor="password" className="text-slv-text mb-1.5 block text-xs font-semibold">
              New password
            </label>
            <div className="relative">
              <Lock
                className="text-slv-text-muted pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2"
                aria-hidden="true"
              />
              <Input
                id="password"
                type="password"
                autoComplete="new-password"
                placeholder="At least 8 characters"
                className="pl-10"
                aria-invalid={Boolean(errors.password)}
                {...register("password")}
              />
            </div>
            {errors.password ? (
              <p className="text-status-red-text mt-1 text-xs">{errors.password.message}</p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="confirmPassword"
              className="text-slv-text mb-1.5 block text-xs font-semibold"
            >
              Confirm password
            </label>
            <div className="relative">
              <Lock
                className="text-slv-text-muted pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2"
                aria-hidden="true"
              />
              <Input
                id="confirmPassword"
                type="password"
                autoComplete="new-password"
                placeholder="Re-enter your password"
                className="pl-10"
                aria-invalid={Boolean(errors.confirmPassword)}
                {...register("confirmPassword")}
              />
            </div>
            {errors.confirmPassword ? (
              <p className="text-status-red-text mt-1 text-xs">{errors.confirmPassword.message}</p>
            ) : null}
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "Saving password..." : "Save password & continue"}
          </Button>
        </form>
      )}
    </AuthShell>
  );
}
