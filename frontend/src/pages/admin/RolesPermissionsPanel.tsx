import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PermissionKey } from "@pulse/shared";
import * as rolesApi from "../../api/roles.js";

export function RolesPermissionsPanel() {
  const queryClient = useQueryClient();

  const { data: permissions } = useQuery({ queryKey: ["permissions"], queryFn: rolesApi.listPermissions });
  const { data: roles } = useQuery({ queryKey: ["roles"], queryFn: rolesApi.listRoles });

  const toggleMutation = useMutation({
    mutationFn: (vars: { roleId: string; permissionKey: PermissionKey; enabled: boolean }) =>
      rolesApi.setRolePermission(vars.roleId, vars.permissionKey, vars.enabled),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["roles"] }),
  });

  if (!permissions || !roles) {
    return <div className="empty-state">Lädt…</div>;
  }

  return (
    <div className="card" style={{ overflowX: "auto" }}>
      <table style={{ borderCollapse: "collapse", width: "100%" }}>
        <thead>
          <tr>
            <th style={{ textAlign: "left", padding: "8px 12px" }}>Berechtigung</th>
            {roles.map((role) => (
              <th key={role.id} style={{ textAlign: "center", padding: "8px 12px" }}>
                {role.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {permissions.map((permission) => (
            <tr key={permission.key} style={{ borderTop: "1px solid var(--color-separator)" }}>
              <td style={{ padding: "8px 12px" }}>
                <div>{permission.description}</div>
                <div className="patient-meta">{permission.key}</div>
              </td>
              {roles.map((role) => (
                <td key={role.id} style={{ textAlign: "center", padding: "8px 12px" }}>
                  <input
                    type="checkbox"
                    checked={role.permissions.includes(permission.key)}
                    onChange={(e) =>
                      toggleMutation.mutate({ roleId: role.id, permissionKey: permission.key, enabled: e.target.checked })
                    }
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
