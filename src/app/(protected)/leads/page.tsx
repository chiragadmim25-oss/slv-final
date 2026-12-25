import { ModuleAccessGuard } from "@/components/auth/permission-gate";
import { LeadsView } from "@/components/leads/leads-view";

export default function LeadsPage() {
  return (
    <ModuleAccessGuard module="leads" pageTitle="Leads">
      <LeadsView />
    </ModuleAccessGuard>
  );
}
