import { NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext.js";
import { LivePill } from "./LivePill.js";

const ADMIN_PERMISSIONS = [
  "users:manage",
  "roles:manage",
  "org_units:manage",
  "goae_codes:manage",
  "audit:read",
] as const;

export function Layout() {
  const { user, logout, hasPermission } = useAuth();
  const canSeeAdmin = ADMIN_PERMISSIONS.some((key) => hasPermission(key));
  const canSeeDashboard = hasPermission("stats:read");

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">Pulse</div>
        {canSeeDashboard && (
          <NavLink to="/dashboard" className={({ isActive }) => `sidebar-link${isActive ? " active" : ""}`}>
            Dashboard
          </NavLink>
        )}
        <NavLink to="/patients" className={({ isActive }) => `sidebar-link${isActive ? " active" : ""}`}>
          Patienten
        </NavLink>
        <NavLink to="/appointments" className={({ isActive }) => `sidebar-link${isActive ? " active" : ""}`}>
          Termine
        </NavLink>
        {canSeeAdmin && (
          <NavLink to="/admin" className={({ isActive }) => `sidebar-link${isActive ? " active" : ""}`}>
            Verwaltung
          </NavLink>
        )}
        <div className="sidebar-footer">
          <div className="patient-meta" style={{ marginBottom: 8 }}>
            {user?.firstName} {user?.lastName}
          </div>
          <button className="logout-button" onClick={logout}>
            Abmelden
          </button>
        </div>
      </aside>
      <div className="main-column">
        <div className="topbar">
          <LivePill />
        </div>
        <div className="content">
          <Outlet />
        </div>
      </div>
    </div>
  );
}
