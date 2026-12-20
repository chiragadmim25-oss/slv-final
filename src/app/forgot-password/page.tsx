"use client";

import * as React from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, CheckCircle2, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { forgotPasswordSchema, type ForgotPasswordInput } from "@/lib/validators/auth";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";

export default function ForgotPasswordPage() {
  const [sentTo, setSentTo] = React.useState<string | null>(null);
  const [formError, setFormError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  const onSubmit = async (values: ForgotPasswordInput) => {
    setFormError(null);
    const supabase = createClient();
    const redirectTo = `${window.location.origin}/auth/callback?next=/accept-invite`;

    const { error } = await supabase.auth.resetPasswordForEmail(values.email, {
      redirectTo,
    });

    if (error) {
      setFormError(error.message);
      return;
    }

    setSentTo(values.email);
    toast.success("Password reset email sent");
  };

  return (
    <AuthShell
      title="Reset password"
      subtitle="Enter your work email and we will send you a link to set a new password."
    >
      {sentTo ? (
        <div className="space-y-4 text-center">
          <div className="bg-status-green-bg text-status-green-text mx-auto flex h-12 w-12 items-center justify-center rounded-[16px]">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="text-slv-text text-sm font-medium">
            If an account exists for <strong>{sentTo}</strong>, a reset link has been sent.
          </p>
          <Button variant="secondary" asChild className="w-full">
            <Link href="/login">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to sign in
            </Link>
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
            <label htmlFor="email" className="text-slv-text mb-1.5 block text-xs font-semibold">
              Work email
            </label>
            <div className="relative">
              <Mail
                className="text-slv-text-muted pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2"
                aria-hidden="true"
              />
              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="name@slvproperties.in"
                className="pl-10"
                aria-invalid={Boolean(errors.email)}
                {...register("email")}
              />
            </div>
            {errors.email ? (
              <p className="text-status-red-text mt-1 text-xs">{errors.email.message}</p>
            ) : null}
          </div>

          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? "Sending link..." : "Send reset link"}
          </Button>

          <div className="text-center">
            <Link
              href="/login"
              className="text-slv-indigo-ink inline-flex items-center gap-1.5 text-xs font-semibold hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to sign in
            </Link>
          </div>
        </form>
      )}
    </AuthShell>
  );
}
