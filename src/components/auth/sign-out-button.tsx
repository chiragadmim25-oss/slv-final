"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button, type ButtonProps } from "@/components/ui/button";

export function SignOutButton({
  variant = "secondary",
  children,
  ...props
}: ButtonProps) {
  const router = useRouter();
  const [loading, setLoading] = React.useState(false);

  const handleSignOut = async () => {
    setLoading(true);
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  };

  return (
    <Button variant={variant} onClick={handleSignOut} disabled={loading} {...props}>
      <LogOut className="h-4 w-4" aria-hidden="true" />
      {children ?? (loading ? "Signing out..." : "Sign out")}
    </Button>
  );
}
