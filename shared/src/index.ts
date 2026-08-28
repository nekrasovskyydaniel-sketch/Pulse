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

export const InvoiceStatus = ["DRAFT", "SENT", "PAID", "OVERDUE", "CANCELLED"] as const;
export type InvoiceStatus = (typeof InvoiceStatus)[number];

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
  { key: "invoices:read", description: "Rechnungen einsehen und exportieren" },
  { key: "invoices:write", description: "Rechnungen erstellen, bearbeiten und mahnen" },
  { key: "goae_codes:manage", description: "GOÄ-Ziffern-Stammdaten verwalten" },
  { key: "stats:read", description: "Statistiken und Dashboard einsehen" },
  { key: "ai:use", description: "KI-Assistenzfunktionen nutzen (Arztbrief, Dokumentenimport, Übersetzung)" },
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
    description: "Behandlung: Patienten, Fälle, Termine und Abrechnung",
    permissions: [
      "patients:read",
      "patients:write",
      "cases:read",
      "cases:write",
      "appointments:read",
      "appointments:write",
      "invoices:read",
      "invoices:write",
      "ai:use",
    ],
  },
  {
    name: "Praxispersonal",
    description: "Empfang/MFA: Patienten, Termine und Abrechnung, ohne Fallbearbeitung",
    permissions: [
      "patients:read",
      "patients:write",
      "cases:read",
      "appointments:read",
      "appointments:write",
      "invoices:read",
      "invoices:write",
      "ai:use",
    ],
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

// ---------------------------------------------------------------------------
// GOÄ-Abrechnung: Ziffern-Stammdaten, Rechnungen, Rechnungspositionen
// ---------------------------------------------------------------------------

export const goaeCodeSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  description: z.string(),
  points: z.string(), // Decimal als String übertragen, um Präzision zu erhalten
  category: z.string().nullable(),
});
export type GoaeCode = z.infer<typeof goaeCodeSchema>;

export const createGoaeCodeInputSchema = z.object({
  code: z.string().min(1).max(20),
  description: z.string().min(1).max(300),
  points: z.string().regex(/^\d+(\.\d{1,2})?$/, "points must be a decimal with at most 2 places"),
  category: z.string().max(100).optional().nullable(),
});
export type CreateGoaeCodeInput = z.infer<typeof createGoaeCodeInputSchema>;

export const invoiceItemInputSchema = z.object({
  goaeCodeId: z.string().uuid(),
  factor: z.string().regex(/^\d(\.\d{1,2})?$/, "factor must be a decimal between 0 and 9 with at most 2 places"),
  quantity: z.number().int().min(1).max(999).default(1),
  justification: z.string().max(1000).optional().nullable(),
});
export type InvoiceItemInput = z.infer<typeof invoiceItemInputSchema>;

export const invoiceItemSchema = z.object({
  id: z.string().uuid(),
  goaeCodeId: z.string().uuid(),
  goaeCode: goaeCodeSchema,
  factor: z.string(),
  quantity: z.number().int(),
  justification: z.string().nullable(),
  amountCents: z.number().int(),
});
export type InvoiceItem = z.infer<typeof invoiceItemSchema>;

export const createInvoiceInputSchema = z.object({
  caseId: z.string().uuid(),
  dueAt: z.string().datetime().optional().nullable(),
  items: z.array(invoiceItemInputSchema).min(1),
});
export type CreateInvoiceInput = z.infer<typeof createInvoiceInputSchema>;

export const updateInvoiceInputSchema = z.object({
  status: z.enum(InvoiceStatus).optional(),
  dueAt: z.string().datetime().optional().nullable(),
  items: z.array(invoiceItemInputSchema).min(1).optional(),
});
export type UpdateInvoiceInput = z.infer<typeof updateInvoiceInputSchema>;

export const invoiceSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  caseId: z.string().uuid(),
  patientId: z.string().uuid(),
  invoiceNumber: z.string(),
  status: z.enum(InvoiceStatus),
  issuedAt: z.string(),
  dueAt: z.string().nullable(),
  paidAt: z.string().nullable(),
  reminderLevel: z.number().int(),
  lastReminderAt: z.string().nullable(),
  totalCents: z.number().int(),
  items: z.array(invoiceItemSchema),
});
export type Invoice = z.infer<typeof invoiceSchema>;

// ---------------------------------------------------------------------------
// Statistiken / Dashboard (Phase 4) — ausschließlich aggregierte Kennzahlen,
// keine einzelpatientenbezogenen Daten.
// ---------------------------------------------------------------------------

export const statsOverviewSchema = z.object({
  revenueCents: z.number().int(),
  outstandingCents: z.number().int(),
  appointmentCount: z.number().int(),
  newPatientCount: z.number().int(),
});
export type StatsOverview = z.infer<typeof statsOverviewSchema>;

export const revenueByPeriodEntrySchema = z.object({
  periodStart: z.string(),
  revenueCents: z.number().int(),
});
export type RevenueByPeriodEntry = z.infer<typeof revenueByPeriodEntrySchema>;

export const topGoaeCodeEntrySchema = z.object({
  code: z.string(),
  description: z.string(),
  count: z.number().int(),
  revenueCents: z.number().int(),
});
export type TopGoaeCodeEntry = z.infer<typeof topGoaeCodeEntrySchema>;

export const doctorUtilizationEntrySchema = z.object({
  doctorId: z.string().uuid(),
  doctorName: z.string(),
  appointmentCount: z.number().int(),
  bookedMinutes: z.number().int(),
});
export type DoctorUtilizationEntry = z.infer<typeof doctorUtilizationEntrySchema>;

// ---------------------------------------------------------------------------
// KI-Assistenz (Phase 5): Arztbrief- und Notiz-Entwürfe, Übersetzung.
// Jeder Entwurf durchläuft Entwurf -> Geprüft -> Übernommen/Verworfen und
// wird nie automatisch in die Akte geschrieben (siehe ARCHITECTURE.md).
// ---------------------------------------------------------------------------

export const AiDraftType = ["NOTE_TO_LETTER", "DOCUMENT_TO_NOTE", "NOTE_HIGHLIGHTS"] as const;
export type AiDraftType = (typeof AiDraftType)[number];

export const AiDraftStatus = ["DRAFT", "REVIEWED", "APPLIED", "REJECTED"] as const;
export type AiDraftStatus = (typeof AiDraftStatus)[number];

export const letterDraftContentSchema = z.object({
  subject: z.string(),
  salutation: z.string(),
  anamnese: z.string(),
  befund: z.string(),
  empfehlung: z.string(),
  closing: z.string(),
});
export type LetterDraftContent = z.infer<typeof letterDraftContentSchema>;

export const NoteHighlightCategory = ["ALLERGY", "MEDICATION", "DIAGNOSIS", "ACTION_ITEM", "OTHER"] as const;
export type NoteHighlightCategory = (typeof NoteHighlightCategory)[number];

export const noteDraftContentSchema = z.object({
  summary: z.string(),
  highlights: z.array(
    z.object({
      category: z.enum(NoteHighlightCategory),
      text: z.string(),
    }),
  ),
});
export type NoteDraftContent = z.infer<typeof noteDraftContentSchema>;

export const aiDraftSchema = z.object({
  id: z.string().uuid(),
  organizationId: z.string().uuid(),
  caseId: z.string().uuid().nullable(),
  patientId: z.string().uuid(),
  type: z.enum(AiDraftType),
  status: z.enum(AiDraftStatus),
  content: z.union([letterDraftContentSchema, noteDraftContentSchema]),
  createdByUserId: z.string().uuid(),
  createdAt: z.string(),
  updatedAt: z.string(),
  appliedAt: z.string().nullable(),
});
export type AiDraft = z.infer<typeof aiDraftSchema>;

export const createNoteToLetterInputSchema = z.object({
  patientId: z.string().uuid(),
  caseId: z.string().uuid().optional().nullable(),
});
export type CreateNoteToLetterInput = z.infer<typeof createNoteToLetterInputSchema>;

export const createNoteHighlightsInputSchema = z.object({
  patientId: z.string().uuid(),
  caseId: z.string().uuid().optional().nullable(),
  text: z.string().min(1).max(20000),
});
export type CreateNoteHighlightsInput = z.infer<typeof createNoteHighlightsInputSchema>;

export const updateAiDraftInputSchema = z.object({
  content: z.union([letterDraftContentSchema, noteDraftContentSchema]),
  markReviewed: z.boolean().optional(),
});
export type UpdateAiDraftInput = z.infer<typeof updateAiDraftInputSchema>;

export const TranslationLanguage = ["DE", "EN", "RU", "UK", "AR"] as const;
export type TranslationLanguage = (typeof TranslationLanguage)[number];

export const translateInputSchema = z.object({
  text: z.string().min(1).max(20000),
  targetLanguage: z.enum(TranslationLanguage),
});
export type TranslateInput = z.infer<typeof translateInputSchema>;

export const translateOutputSchema = z.object({
  translatedText: z.string(),
  provider: z.enum(["deepl", "claude"]),
});
export type TranslateOutput = z.infer<typeof translateOutputSchema>;
