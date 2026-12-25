import { ModuleAccessGuard } from "@/components/auth/permission-gate";
import { AppointmentsView } from "@/components/appointments/appointments-view";

export default function AppointmentsPage() {
  return (
    <ModuleAccessGuard module="appointments" pageTitle="Appointments">
      <AppointmentsView />
    </ModuleAccessGuard>
  );
}
