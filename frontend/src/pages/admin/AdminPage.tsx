import { useMemo, useState } from "react";
import type { PermissionKey } from "@pulse/shared";
import { useAuth } from "../../context/AuthContext.js";
import { RolesPermissionsPanel } from "./RolesPermissionsPanel.js";
import { AdminUsersPanel } from "./AdminUsersPanel.js";
import { OrganizationUnitsPanel } from "./OrganizationUnitsPanel.js";
import { AuditLogPanel } from "./AuditLogPanel.js";
import { GoaeCodesPanel } from "./GoaeCodesPanel.js";

type TabId = "roles" | "users" | "units" | "goae" | "audit";

const TABS: { id: TabId; label: string; permission: PermissionKey }[] = [
  { id: "roles", label: "Rollen & Rechte", permission: "roles:manage" },
  { id: "users", label: "Benutzer", permission: "users:manage" },
  { id: "units", label: "Organisationseinheiten", permission: "org_units:manage" },
  { id: "goae", label: "GOÄ-Ziffern", permission: "goae_codes:manage" },
  { id: "audit", label: "Audit-Log", permission: "audit:read" },
];

export function AdminPage() {
  const { hasPermission } = useAuth();
  const visibleTabs = useMemo(() => TABS.filter((tab) => hasPermission(tab.permission)), [hasPermission]);
  const [tab, setTab] = useState<TabId | null>(visibleTabs[0]?.id ?? null);

  const activeTab = tab && visibleTabs.some((t) => t.id === tab) ? tab : visibleTabs[0]?.id ?? null;

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Verwaltung</h1>
      </div>

      <div className="tabs">
        {visibleTabs.map((t) => (
          <button key={t.id} className={`tab${activeTab === t.id ? " active" : ""}`} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === "roles" && <RolesPermissionsPanel />}
      {activeTab === "users" && <AdminUsersPanel />}
      {activeTab === "units" && <OrganizationUnitsPanel />}
      {activeTab === "goae" && <GoaeCodesPanel />}
      {activeTab === "audit" && <AuditLogPanel />}
      {!activeTab && <div className="empty-state">Keine Berechtigung für Verwaltungsbereiche.</div>}
    </div>
  );
}
