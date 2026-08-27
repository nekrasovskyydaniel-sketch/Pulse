import type { Appointment, Case, OrganizationUnit, Patient, User } from "@prisma/client";
import { decryptNullable } from "./crypto.js";
import type {
  AdminUser,
  Appointment as AppointmentDto,
  Case as CaseDto,
  OrganizationUnit as OrganizationUnitDto,
  Patient as PatientDto,
  User as UserDto,
} from "@pulse/shared";

export function toUserDto(user: User): UserDto {
  return {
    id: user.id,
    organizationId: user.organizationId,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    role: user.role,
    createdAt: user.createdAt.toISOString(),
  };
}

export function toPatientDto(patient: Patient): PatientDto {
  return {
    id: patient.id,
    organizationId: patient.organizationId,
    firstName: patient.firstName,
    lastName: patient.lastName,
    dateOfBirth: patient.dateOfBirth.toISOString().slice(0, 10),
    sex: patient.sex,
    phone: patient.phone,
    email: patient.email,
    addressLine: patient.addressLine,
    insuranceNumber: decryptNullable(patient.insuranceNumberEnc),
    allergies: decryptNullable(patient.allergiesEnc),
    notes: decryptNullable(patient.notesEnc),
    isFavorite: patient.isFavorite,
    createdAt: patient.createdAt.toISOString(),
    updatedAt: patient.updatedAt.toISOString(),
  };
}

export function toCaseDto(c: Case): CaseDto {
  return {
    id: c.id,
    organizationId: c.organizationId,
    patientId: c.patientId,
    title: c.title,
    description: c.description,
    status: c.status,
    openedAt: c.openedAt.toISOString(),
    closedAt: c.closedAt ? c.closedAt.toISOString() : null,
  };
}

export function toAdminUserDto(user: User, roleIds: string[]): AdminUser {
  return { ...toUserDto(user), roleIds };
}

export function toOrganizationUnitDto(unit: OrganizationUnit): OrganizationUnitDto {
  return {
    id: unit.id,
    organizationId: unit.organizationId,
    name: unit.name,
    createdAt: unit.createdAt.toISOString(),
    updatedAt: unit.updatedAt.toISOString(),
  };
}

export function toAppointmentDto(a: Appointment): AppointmentDto {
  return {
    id: a.id,
    organizationId: a.organizationId,
    patientId: a.patientId,
    caseId: a.caseId,
    doctorId: a.doctorId,
    title: a.title,
    type: a.type,
    status: a.status,
    startTime: a.startTime.toISOString(),
    endTime: a.endTime.toISOString(),
    notes: decryptNullable(a.notesEnc),
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  };
}
