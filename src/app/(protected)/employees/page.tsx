import { ModuleAccessGuard } from "@/components/auth/permission-gate";
import { EmployeesView } from "@/components/employees/employees-view";

export default function EmployeesPage() {
  return (
    <ModuleAccessGuard module="employees" pageTitle="Employees">
      <EmployeesView />
    </ModuleAccessGuard>
  );
}
