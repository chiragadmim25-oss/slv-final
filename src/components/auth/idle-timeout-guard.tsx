"use client";

import * as React from "react";
import { useCurrentUser } from "@/components/auth/auth-context";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

export interface IdleTimeoutGuardProps {
  timeoutMinutes?: number;
  warningSeconds?: number;
  children: React.ReactNode;
}

export function IdleTimeoutGuard({
  timeoutMinutes = 30,
  warningSeconds = 60,
  children,
}: IdleTimeoutGuardProps) {
  const { user, signOut } = useCurrentUser();
  const [warningOpen, setWarningOpen] = React.useState(false);
  const [secondsLeft, setSecondsLeft] = React.useState(warningSeconds);

  const totalMs = Math.max(1, timeoutMinutes) * 60_000;
  const warnMs = Math.min(warningSeconds * 1000, Math.floor(totalMs / 2));
  const warnAtMs = Math.max(5_000, totalMs - warnMs);

  const lastActivityRef = React.useRef<number>(0);
  const signingOutRef = React.useRef(false);
  const warningOpenRef = React.useRef(false);

  React.useEffect(() => {
    warningOpenRef.current = warningOpen;
  }, [warningOpen]);

  const resetActivity = React.useCallback(() => {
    lastActivityRef.current = Date.now();
    warningOpenRef.current = false;
    setWarningOpen(false);
    setSecondsLeft(Math.ceil(warnMs / 1000));
  }, [warnMs]);

  React.useEffect(() => {
    if (!user) return;
    lastActivityRef.current = Date.now();
    signingOutRef.current = false;

    let throttleAt = 0;
    const onActivity = () => {
      if (warningOpenRef.current) return;
      const now = Date.now();
      if (now - throttleAt < 5000) return;
      throttleAt = now;
      lastActivityRef.current = now;
    };

    const events: Array<keyof WindowEventMap> = [
      "mousemove",
      "keydown",
      "mousedown",
      "scroll",
      "touchstart",
    ];
    events.forEach((evt) => window.addEventListener(evt, onActivity, { passive: true }));

    const interval = window.setInterval(() => {
      const elapsed = Date.now() - lastActivityRef.current;
      if (elapsed >= totalMs && !signingOutRef.current) {
        signingOutRef.current = true;
        void signOut("idle");
        return;
      }
      if (elapsed >= warnAtMs) {
        const remaining = Math.max(0, Math.ceil((totalMs - elapsed) / 1000));
        setSecondsLeft(remaining);
        setWarningOpen(true);
      }
    }, 1000);

    return () => {
      events.forEach((evt) => window.removeEventListener(evt, onActivity));
      window.clearInterval(interval);
    };
  }, [user, totalMs, warnAtMs, signOut]);

  return (
    <>
      {children}
      <ConfirmDialog
        open={warningOpen}
        onOpenChange={(open) => {
          if (!open) resetActivity();
        }}
        title="Still there?"
        description={`For security, you will be signed out in ${secondsLeft} second${secondsLeft === 1 ? "" : "s"} due to inactivity.`}
        confirmLabel="Stay signed in"
        cancelLabel="Sign out now"
        onConfirm={resetActivity}
      />
    </>
  );
}
