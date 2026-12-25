import { ModuleAccessGuard } from "@/components/auth/permission-gate";
import { VerificationView } from "@/components/verification/verification-view";

export default function VerificationPage() {
  return (
    <ModuleAccessGuard module="verification" pageTitle="Verification">
      <VerificationView />
    </ModuleAccessGuard>
  );
}
