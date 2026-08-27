import { Navigate, Outlet } from "react-router-dom";
import type { PermissionKey } from "@pulse/shared";
import { useAuth } from "../context/AuthContext.js";

export function RequireAnyPermission({ permissions }: { permissions: PermissionKey[] }) {
  const { hasPermission } = useAuth();

  if (!permissions.some((key) => hasPermission(key))) {
    return <Navigate to="/patients" replace />;
  }

  return <Outlet />;
}
