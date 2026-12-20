import { redirect } from "next/navigation";
import { ShieldOff } from "lucide-react";
import { getCurrentUserSnapshot } from "@/lib/auth/get-current-user";
import { isUserActiveWithRole } from "@/lib/auth/permissions";
import { AuthShell } from "@/components/auth/auth-shell";
import { StatusBadge } from "@/components/ui/badge";
import { SignOutButton } from "@/components/auth/sign-out-button";

export default async function NoAccessPage() {
  const snapshot = await getCurrentUserSnapshot();

  if (!snapshot) {
    redirect("/login");
  }

  if (isUserActiveWithRole(snapshot.profile, snapshot.role)) {
    redirect("/dashboard?range=30");
  }

  const status = snapshot.profile?.status ?? "invited";
  const hasRole = Boolean(snapshot.profile?.roleId && snapshot.role);

  let title = "No workspace access yet";
  let description =
    "Your account is signed in, but an administrator has not assigned you a role yet. Contact your Super admin to grant access.";

  if (status === "suspended") {
    title = "Account suspended";
    description =
      "Your SLV Properties account has been suspended by an administrator. Contact your Super admin if you believe this is an error.";
  } else if (hasRole && status === "invited") {
    title = "Account pending activation";
    description =
      "Your account is currently marked as invited. An administrator must activate your profile before you can access the workspace.";
  }

  return (
    <AuthShell title={title} subtitle={description}>
      <div className="space-y-5 text-center">
        <div className="bg-status-red-bg text-status-red-text mx-auto flex h-14 w-14 items-center justify-center rounded-[18px]">
          <ShieldOff className="h-6 w-6" aria-hidden="true" />
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <StatusBadge
            status={status === "suspended" ? "Suspended" : hasRole ? "Invited" : "No role"}
            tone={status === "suspended" ? "red" : "amber"}
          />
          {snapshot.email ? (
            <span className="text-slv-text-muted text-xs">{snapshot.email}</span>
          ) : null}
        </div>

        <SignOutButton className="w-full" />
      </div>
    </AuthShell>
  );
}
