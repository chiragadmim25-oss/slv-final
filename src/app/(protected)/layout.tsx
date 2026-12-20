import { redirect } from "next/navigation";
import { getCurrentUserSnapshot } from "@/lib/auth/get-current-user";
import { isAdminRoleName, isUserActiveWithRole } from "@/lib/auth/permissions";
import { AuthProvider } from "@/components/auth/auth-context";
import { IdleTimeoutGuard } from "@/components/auth/idle-timeout-guard";
import { QueryProvider } from "@/components/providers/query-provider";
import { DateRangeProvider } from "@/components/shell/date-range-context";
import { AppShell } from "@/components/shell/app-shell";

export default async function ProtectedLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const snapshot = await getCurrentUserSnapshot();

  if (!snapshot) {
    redirect("/login");
  }

  if (!isUserActiveWithRole(snapshot.profile, snapshot.role)) {
    redirect("/no-access");
  }

  const requiresAdminMfa =
    snapshot.security.require2faAdmins && isAdminRoleName(snapshot.role?.name);

  if (requiresAdminMfa) {
    if (!snapshot.mfa.hasVerifiedTotp) {
      redirect("/mfa-enroll");
    }
    if (snapshot.mfa.currentLevel !== "aal2") {
      redirect("/mfa-verify");
    }
  } else if (snapshot.mfa.nextLevel === "aal2" && snapshot.mfa.currentLevel !== "aal2") {
    redirect("/mfa-verify");
  }

  return (
    <AuthProvider initialUser={snapshot}>
      <QueryProvider>
        <IdleTimeoutGuard timeoutMinutes={snapshot.security.sessionTimeoutMinutes}>
          <DateRangeProvider>
            <AppShell>{children}</AppShell>
          </DateRangeProvider>
        </IdleTimeoutGuard>
      </QueryProvider>
    </AuthProvider>
  );
}
