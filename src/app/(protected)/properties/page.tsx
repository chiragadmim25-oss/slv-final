import { ModuleAccessGuard } from "@/components/auth/permission-gate";
import { PropertiesView } from "@/components/properties/properties-view";

export default function PropertiesPage() {
  return (
    <ModuleAccessGuard module="properties" pageTitle="Properties">
      <PropertiesView />
    </ModuleAccessGuard>
  );
}
