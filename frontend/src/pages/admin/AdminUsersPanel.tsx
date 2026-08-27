import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AdminUser, Role } from "@pulse/shared";
import * as adminUsersApi from "../../api/adminUsers.js";
import * as rolesApi from "../../api/roles.js";

function UserRoleRow({ user, roles }: { user: AdminUser; roles: Role[] }) {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<Set<string>>(new Set(user.roleIds));
  const dirty =
    selected.size !== user.roleIds.length || user.roleIds.some((id) => !selected.has(id));

  const mutation = useMutation({
    mutationFn: () => adminUsersApi.setUserRoles(user.id, Array.from(selected)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["admin-users"] }),
  });

  function toggle(roleId: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(roleId)) next.delete(roleId);
      else next.add(roleId);
      return next;
    });
  }

  return (
    <tr style={{ borderTop: "1px solid var(--color-separator)" }}>
      <td style={{ padding: "8px 12px" }}>
        {user.firstName} {user.lastName}
        <div className="patient-meta">{user.email}</div>
      </td>
      {roles.map((role) => (
        <td key={role.id} style={{ textAlign: "center", padding: "8px 12px" }}>
          <input type="checkbox" checked={selected.has(role.id)} onChange={() => toggle(role.id)} />
        </td>
      ))}
      <td style={{ padding: "8px 12px" }}>
        <button className="btn btn-secondary" disabled={!dirty || mutation.isPending} onClick={() => mutation.mutate()}>
          Speichern
        </button>
      </td>
    </tr>
  );
}

function NewUserForm({ roles }: { roles: Role[] }) {
  const queryClient = useQueryClient();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [roleIds, setRoleIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: adminUsersApi.createAdminUser,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-users"] });
      setEmail("");
      setPassword("");
      setFirstName("");
      setLastName("");
      setRoleIds(new Set());
    },
  });

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await mutation.mutateAsync({ email, password, firstName, lastName, roleIds: Array.from(roleIds) });
    } catch {
      setError("Benutzer konnte nicht angelegt werden. E-Mail evtl. bereits vergeben oder Passwort zu kurz (min. 10 Zeichen).");
    }
  }

  function toggle(roleId: string) {
    setRoleIds((prev) => {
      const next = new Set(prev);
      if (next.has(roleId)) next.delete(roleId);
      else next.add(roleId);
      return next;
    });
  }

  return (
    <form className="card" style={{ marginBottom: 16 }} onSubmit={handleSubmit}>
      <h3 style={{ marginTop: 0 }}>Neuer Benutzer</h3>
      {error && <div className="auth-error">{error}</div>}
      <div className="form-grid">
        <label className="form-field">
          Vorname
          <input required value={firstName} onChange={(e) => setFirstName(e.target.value)} />
        </label>
        <label className="form-field">
          Nachname
          <input required value={lastName} onChange={(e) => setLastName(e.target.value)} />
        </label>
        <label className="form-field">
          E-Mail
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="form-field">
          Passwort
          <input type="password" required minLength={10} value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <div className="form-field span-2">
          Rollen
          <div style={{ display: "flex", gap: 14, fontWeight: 400 }}>
            {roles.map((role) => (
              <label key={role.id} style={{ display: "flex", alignItems: "center", gap: 4 }}>
                <input type="checkbox" checked={roleIds.has(role.id)} onChange={() => toggle(role.id)} />
                {role.name}
              </label>
            ))}
          </div>
        </div>
      </div>
      <div className="modal-actions" style={{ justifyContent: "flex-start" }}>
        <button type="submit" className="btn btn-primary" disabled={mutation.isPending}>
          Anlegen
        </button>
      </div>
    </form>
  );
}

export function AdminUsersPanel() {
  const { data: users } = useQuery({ queryKey: ["admin-users"], queryFn: adminUsersApi.listAdminUsers });
  const { data: roles } = useQuery({ queryKey: ["roles"], queryFn: rolesApi.listRoles });

  if (!users || !roles) {
    return <div className="empty-state">Lädt…</div>;
  }

  return (
    <div>
      <NewUserForm roles={roles} />
      <div className="card" style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead>
            <tr>
              <th style={{ textAlign: "left", padding: "8px 12px" }}>Benutzer</th>
              {roles.map((role) => (
                <th key={role.id} style={{ textAlign: "center", padding: "8px 12px" }}>
                  {role.name}
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <UserRoleRow key={user.id} user={user} roles={roles} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
