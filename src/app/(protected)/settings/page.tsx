import { ModuleAccessGuard } from "@/components/auth/permission-gate";
import { SettingsView } from "@/components/settings/settings-view";

export default function SettingsPage() {
  return (
    <ModuleAccessGuard module="settings" pageTitle="Settings">
      <SettingsView />
    </ModuleAccessGuard>
  );
}
