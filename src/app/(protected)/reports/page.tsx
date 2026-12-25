import { ModuleAccessGuard } from "@/components/auth/permission-gate";
import { ReportsView } from "@/components/reports/reports-view";

export default function ReportsPage() {
  return (
    <ModuleAccessGuard module="reports" pageTitle="Reports">
      <ReportsView />
    </ModuleAccessGuard>
  );
}
