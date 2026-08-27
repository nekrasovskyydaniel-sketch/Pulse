import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout.js";
import { ProtectedRoute } from "./components/ProtectedRoute.js";
import { RequireAnyPermission } from "./components/RequireAnyPermission.js";
import { LoginPage } from "./pages/LoginPage.js";
import { PatientsPage } from "./pages/PatientsPage.js";
import { PatientDetailPage } from "./pages/PatientDetailPage.js";
import { AppointmentsPage } from "./pages/AppointmentsPage.js";
import { AdminPage } from "./pages/admin/AdminPage.js";
import { DashboardPage } from "./pages/DashboardPage.js";

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<Layout />}>
          <Route path="/patients" element={<PatientsPage />} />
          <Route path="/patients/:id" element={<PatientDetailPage />} />
          <Route path="/appointments" element={<AppointmentsPage />} />
          <Route element={<RequireAnyPermission permissions={["stats:read"]} />}>
            <Route path="/dashboard" element={<DashboardPage />} />
          </Route>
          <Route
            element={
              <RequireAnyPermission
                permissions={["users:manage", "roles:manage", "org_units:manage", "goae_codes:manage", "audit:read"]}
              />
            }
          >
            <Route path="/admin" element={<AdminPage />} />
          </Route>
          <Route path="/" element={<Navigate to="/patients" replace />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
