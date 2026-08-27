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
