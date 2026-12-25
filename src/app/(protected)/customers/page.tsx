import { ModuleAccessGuard } from "@/components/auth/permission-gate";
import { CustomersView } from "@/components/customers/customers-view";

export default function CustomersPage() {
  return (
    <ModuleAccessGuard module="customers" pageTitle="Customers">
      <CustomersView />
    </ModuleAccessGuard>
  );
}
