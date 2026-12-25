import { ModuleAccessGuard } from "@/components/auth/permission-gate";
import { ActivityLogView } from "@/components/activity-log/activity-log-view";

export default function ActivityLogPage() {
  return (
    <ModuleAccessGuard module="activity_log" pageTitle="Activity log">
      <ActivityLogView />
    </ModuleAccessGuard>
  );
}
