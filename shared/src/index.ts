import { z } from "zod";

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------

export const UserRole = ["ADMIN", "DOCTOR", "STAFF"] as const;
export type UserRole = (typeof UserRole)[number];

export const PatientSex = ["MALE", "FEMALE", "DIVERSE", "UNKNOWN"] as const;
export type PatientSex = (typeof PatientSex)[number];

export const CaseStatus = ["OPEN", "CLOSED"] as const;
export type CaseStatus = (typeof CaseStatus)[number];

export const AppointmentStatus = [
  "SCHEDULED",
  "CONFIRMED",
  "CANCELLED",
  "COMPLETED",
  "NO_SHOW",
] as const;
export type AppointmentStatus = (typeof AppointmentStatus)[number];

export const AppointmentType = [
  "CONSULTATION",
  "FOLLOW_UP",
  "PROCEDURE",
  "EMERGENCY",
  "OTHER",
] as const;
export type AppointmentType = (typeof AppointmentType)[number];

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

export const registerInputSchema = z.object({
  organizationName: z.string().min(2).max(200),
  email: z.string().email(),
  password: z.string().min(10).max(200),
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
});
export type RegisterInput = z.infer<typeof registerInputSchema>;

export const loginInputSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});
export type LoginInput = z.infer<typeof loginInputSchema>;

export const userSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  email: z.string().email(),
  firstName: z.string(),
  lastName: z.string(),
  role: z.enum(UserRole),
  createdAt: z.string(),
});
export type User = z.infer<typeof userSchema>;

// ---------------------------------------------------------------------------
// Patients
// ---------------------------------------------------------------------------

export const patientBaseSchema = z.object({
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  dateOfBirth: z.string().date(),
  sex: z.enum(PatientSex).default("UNKNOWN"),
  phone: z.string().max(50).optional().nullable(),
  email: z.string().email().max(200).optional().nullable(),
  addressLine: z.string().max(300).optional().nullable(),
  insuranceNumber: z.string().max(100).optional().nullable(),
  allergies: z.string().max(2000).optional().nullable(),
  notes: z.string().max(5000).optional().nullable(),
  isFavorite: z.boolean().default(false),
});

export const createPatientInputSchema = patientBaseSchema;
export type CreatePatientInput = z.infer<typeof createPatientInputSchema>;

export const updatePatientInputSchema = patientBaseSchema.partial();
export type UpdatePatientInput = z.infer<typeof updatePatientInputSchema>;

export const patientSchema = patientBaseSchema.extend({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Patient = z.infer<typeof patientSchema>;

// ---------------------------------------------------------------------------
// Cases (Behandlungsfälle)
// ---------------------------------------------------------------------------

export const createCaseInputSchema = z.object({
  patientId: z.string().uuid(),
  title: z.string().min(1).max(200),
  description: z.string().max(5000).optional().nullable(),
});
export type CreateCaseInput = z.infer<typeof createCaseInputSchema>;

export const updateCaseInputSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().max(5000).optional().nullable(),
  status: z.enum(CaseStatus).optional(),
});
export type UpdateCaseInput = z.infer<typeof updateCaseInputSchema>;

export const caseSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  patientId: z.string().uuid(),
  title: z.string(),
  description: z.string().nullable(),
  status: z.enum(CaseStatus),
  openedAt: z.string(),
  closedAt: z.string().nullable(),
});
export type Case = z.infer<typeof caseSchema>;

// ---------------------------------------------------------------------------
// Appointments
// ---------------------------------------------------------------------------

export const appointmentBaseSchema = z
  .object({
    patientId: z.string().uuid(),
    caseId: z.string().uuid().optional().nullable(),
    doctorId: z.string().uuid(),
    title: z.string().min(1).max(200),
    type: z.enum(AppointmentType).default("CONSULTATION"),
    status: z.enum(AppointmentStatus).default("SCHEDULED"),
    startTime: z.string().datetime(),
    endTime: z.string().datetime(),
    notes: z.string().max(2000).optional().nullable(),
  })
  .refine((data) => new Date(data.endTime) > new Date(data.startTime), {
    message: "endTime must be after startTime",
    path: ["endTime"],
  });

export const createAppointmentInputSchema = appointmentBaseSchema;
export type CreateAppointmentInput = z.infer<typeof createAppointmentInputSchema>;

export const updateAppointmentInputSchema = z.object({
  caseId: z.string().uuid().optional().nullable(),
  doctorId: z.string().uuid().optional(),
  title: z.string().min(1).max(200).optional(),
  type: z.enum(AppointmentType).optional(),
  status: z.enum(AppointmentStatus).optional(),
  startTime: z.string().datetime().optional(),
  endTime: z.string().datetime().optional(),
  notes: z.string().max(2000).optional().nullable(),
});
export type UpdateAppointmentInput = z.infer<typeof updateAppointmentInputSchema>;

export const appointmentSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  patientId: z.string().uuid(),
  caseId: z.string().uuid().nullable(),
  doctorId: z.string().uuid(),
  title: z.string(),
  type: z.enum(AppointmentType),
  status: z.enum(AppointmentStatus),
  startTime: z.string(),
  endTime: z.string(),
  notes: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Appointment = z.infer<typeof appointmentSchema>;

// ---------------------------------------------------------------------------
// RBAC: permission catalog, default roles, organization units, audit log
// ---------------------------------------------------------------------------

export const PERMISSIONS = [
  { key: "patients:read", description: "Patientendaten einsehen" },
  { key: "patients:write", description: "Patientendaten anlegen, bearbeiten und löschen" },
  { key: "cases:read", description: "Behandlungsfälle einsehen" },
  { key: "cases:write", description: "Behandlungsfälle anlegen und bearbeiten" },
  { key: "appointments:read", description: "Termine einsehen" },
  { key: "appointments:write", description: "Termine anlegen, bearbeiten und absagen" },
  { key: "users:manage", description: "Benutzer anlegen und verwalten" },
  { key: "roles:manage", description: "Rollen und Berechtigungen verwalten" },
  { key: "org_units:manage", description: "Organisationseinheiten verwalten" },
  { key: "audit:read", description: "Audit-Log einsehen" },
] as const;

export type PermissionKey = (typeof PERMISSIONS)[number]["key"];

export interface DefaultRoleDefinition {
  name: string;
  description: string;
  permissions: PermissionKey[];
}

export const DEFAULT_ROLES: DefaultRoleDefinition[] = [
  {
    name: "Admin",
    description: "Vollzugriff, inklusive Benutzer- und Rechteverwaltung",
    permissions: PERMISSIONS.map((p) => p.key),
  },
  {
    name: "Arzt",
    description: "Behandlung: Patienten, Fälle und Termine",
    permissions: [
      "patients:read",
      "patients:write",
      "cases:read",
      "cases:write",
      "appointments:read",
      "appointments:write",
    ],
  },
  {
    name: "Praxispersonal",
    description: "Empfang/MFA: Patienten und Termine, ohne Fallbearbeitung",
    permissions: ["patients:read", "patients:write", "cases:read", "appointments:read", "appointments:write"],
  },
];

export const organizationUnitSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  name: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type OrganizationUnit = z.infer<typeof organizationUnitSchema>;

export const createOrganizationUnitInputSchema = z.object({
  name: z.string().min(1).max(200),
});
export type CreateOrganizationUnitInput = z.infer<typeof createOrganizationUnitInputSchema>;

export const roleSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  name: z.string(),
  isSystem: z.boolean(),
  permissions: z.array(z.string()),
});
export type Role = z.infer<typeof roleSchema>;

export const updateRolePermissionsInputSchema = z.object({
  permissionKey: z.enum(PERMISSIONS.map((p) => p.key) as [PermissionKey, ...PermissionKey[]]),
  enabled: z.boolean(),
});
export type UpdateRolePermissionsInput = z.infer<typeof updateRolePermissionsInputSchema>;

export const adminUserSchema = userSchema.extend({
  roleIds: z.array(z.string().uuid()),
});
export type AdminUser = z.infer<typeof adminUserSchema>;

export const createUserInputSchema = z.object({
  email: z.string().email(),
  password: z.string().min(10).max(200),
  firstName: z.string().min(1).max(100),
  lastName: z.string().min(1).max(100),
  roleIds: z.array(z.string().uuid()).default([]),
});
export type CreateUserInput = z.infer<typeof createUserInputSchema>;

export const setUserRolesInputSchema = z.object({
  roleIds: z.array(z.string().uuid()),
});
export type SetUserRolesInput = z.infer<typeof setUserRolesInputSchema>;

export const auditLogEntrySchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  userId: z.string().uuid().nullable(),
  userName: z.string().nullable(),
  action: z.string(),
  entityType: z.string(),
  entityId: z.string().nullable(),
  createdAt: z.string(),
});
export type AuditLogEntry = z.infer<typeof auditLogEntrySchema>;
