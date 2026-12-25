import { ModuleAccessGuard } from "@/components/auth/permission-gate";
import { UsersRolesView } from "@/components/users-roles/users-roles-view";

export default function UsersRolesPage() {
  return (
    <ModuleAccessGuard module="users_roles" pageTitle="Users & roles">
      <UsersRolesView />
    </ModuleAccessGuard>
  );
}
