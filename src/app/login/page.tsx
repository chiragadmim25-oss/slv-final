"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { loginSchema, type LoginInput } from "@/lib/validators/auth";
import { AuthShell } from "@/components/auth/auth-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";

function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/dashboard?range=30";
  }
  return raw;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const reason = searchParams.get("reason");
  const callbackError = searchParams.get("error");
  const nextPath = safeNext(searchParams.get("next"));

  const [showPassword, setShowPassword] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = async (values: LoginInput) => {
    setFormError(null);
    const supabase = createClient();

    const { error } = await supabase.auth.signInWithPassword({
      email: values.email,
      password: values.password,
    });

    if (error) {
      setFormError("Invalid email or password. Please check your credentials and try again.");
      return;
    }

    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal && aal.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
      toast.success("Signed in. Complete two-factor verification.");
      router.replace(`/mfa-verify?next=${encodeURIComponent(nextPath)}`);
      router.refresh();
      return;
    }

    toast.success("Welcome back to SLV Properties");
    router.replace(nextPath);
    router.refresh();
  };

  return (
    <AuthShell
      title="Sign in"
      subtitle="Access the SLV Properties internal workspace."
    >
      {reason === "idle" ? (
        <div
          role="status"
          className="border-status-amber-border bg-status-amber-bg text-status-amber-text mb-4 rounded-[12px] border px-3.5 py-2.5 text-xs font-medium"
        >
          You were signed out due to inactivity. Please sign in again.
        </div>
      ) : null}

      {callbackError ? (
        <div
          role="alert"
          className="border-status-red-border bg-status-red-bg text-status-red-text mb-4 rounded-[12px] border px-3.5 py-2.5 text-xs font-medium"
        >
          Your sign-in link expired or could not be verified. Please sign in with your password.
        </div>
      ) : null}

      {formError ? (
        <div
          role="alert"
          className="border-status-red-border bg-status-red-bg text-status-red-text mb-4 rounded-[12px] border px-3.5 py-2.5 text-xs font-medium"
        >
          {formError}
        </div>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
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

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="password" className="text-slv-text text-xs font-semibold">
              Password
            </label>
            <Link
              href="/forgot-password"
              className="text-slv-indigo-ink text-xs font-semibold hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Lock
              className="text-slv-text-muted pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2"
              aria-hidden="true"
            />
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Enter your password"
              className="pr-10 pl-10"
              aria-invalid={Boolean(errors.password)}
              {...register("password")}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="text-slv-text-muted hover:text-slv-text absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer p-1"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {errors.password ? (
            <p className="text-status-red-text mt-1 text-xs">{errors.password.message}</p>
          ) : null}
        </div>

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? "Signing in..." : "Sign in"}
        </Button>
      </form>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense fallback={<AuthShell title="Sign in">Loading...</AuthShell>}>
      <LoginForm />
    </React.Suspense>
  );
}
