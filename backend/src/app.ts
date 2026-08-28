import Fastify from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import multipart from "@fastify/multipart";
import { env } from "./env.js";
import { ensurePermissionsSeeded } from "./lib/rbac.js";
import { ensureGoaeCodesSeeded } from "./lib/goaeSeedData.js";
import authenticatePlugin from "./plugins/authenticate.js";
import authRoutes from "./modules/auth/auth.routes.js";
import patientsRoutes from "./modules/patients/patients.routes.js";
import casesRoutes from "./modules/cases/cases.routes.js";
import appointmentsRoutes from "./modules/appointments/appointments.routes.js";
import usersRoutes from "./modules/users/users.routes.js";
import organizationUnitsRoutes from "./modules/organizationUnits/organizationUnits.routes.js";
import rolesRoutes from "./modules/roles/roles.routes.js";
import auditLogRoutes from "./modules/audit/audit.routes.js";
import goaeCodesRoutes from "./modules/goaeCodes/goaeCodes.routes.js";
import invoicesRoutes from "./modules/invoices/invoices.routes.js";
import statsRoutes from "./modules/stats/stats.routes.js";
import aiDraftsRoutes from "./modules/ai/aiDrafts.routes.js";
import translateRoutes from "./modules/ai/translate.routes.js";

export function buildApp() {
  const app = Fastify({
    logger:
      env.NODE_ENV === "test" ? false : env.NODE_ENV === "development" ? { transport: { target: "pino-pretty" } } : true,
  });

  app.register(helmet, {
    // Enforce HTTPS on clients that support HSTS; actual TLS termination
    // happens at the C5-certified hosting provider's edge (see ARCHITECTURE.md).
    hsts: { maxAge: 31536000, includeSubDomains: true },
  });

  app.register(cors, {
    origin: env.CORS_ORIGIN.split(",").map((s) => s.trim()),
    credentials: true,
  });

  app.register(multipart, {
    limits: { fileSize: 15 * 1024 * 1024 },
  });

  app.register(authenticatePlugin);

  app.register(authRoutes);
  app.register(patientsRoutes);
  app.register(casesRoutes);
  app.register(appointmentsRoutes);
  app.register(usersRoutes);
  app.register(organizationUnitsRoutes);
  app.register(rolesRoutes);
  app.register(auditLogRoutes);
  app.register(goaeCodesRoutes);
  app.register(invoicesRoutes);
  app.register(statsRoutes);
  app.register(aiDraftsRoutes);
  app.register(translateRoutes);

  app.addHook("onReady", async () => {
    await ensurePermissionsSeeded();
    await ensureGoaeCodesSeeded();
  });

  app.get("/api/health", async () => ({ status: "ok" }));

  return app;
}
