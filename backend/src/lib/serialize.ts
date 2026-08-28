import type { AiDraft, Appointment, Case, GoaeCode, Invoice, InvoiceItem, OrganizationUnit, Patient, User } from "@prisma/client";
import { decryptField, decryptNullable } from "./crypto.js";
import type {
  AdminUser,
  AiDraft as AiDraftDto,
  Appointment as AppointmentDto,
  Case as CaseDto,
  GoaeCode as GoaeCodeDto,
  Invoice as InvoiceDto,
  InvoiceItem as InvoiceItemDto,
  LetterDraftContent,
  NoteDraftContent,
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

export function toGoaeCodeDto(code: GoaeCode): GoaeCodeDto {
  return {
    id: code.id,
    code: code.code,
    description: code.description,
    points: code.points.toString(),
    category: code.category,
  };
}

type InvoiceItemWithCode = InvoiceItem & { goaeCode: GoaeCode };
type InvoiceWithItems = Invoice & { items: InvoiceItemWithCode[] };

export function toInvoiceItemDto(item: InvoiceItemWithCode): InvoiceItemDto {
  return {
    id: item.id,
    goaeCodeId: item.goaeCodeId,
    goaeCode: toGoaeCodeDto(item.goaeCode),
    factor: item.factor.toString(),
    quantity: item.quantity,
    justification: item.justification,
    amountCents: item.amountCents,
  };
}

export function toInvoiceDto(invoice: InvoiceWithItems): InvoiceDto {
  return {
    id: invoice.id,
    organizationId: invoice.organizationId,
    caseId: invoice.caseId,
    patientId: invoice.patientId,
    invoiceNumber: invoice.invoiceNumber,
    status: invoice.status,
    issuedAt: invoice.issuedAt.toISOString(),
    dueAt: invoice.dueAt ? invoice.dueAt.toISOString() : null,
    paidAt: invoice.paidAt ? invoice.paidAt.toISOString() : null,
    reminderLevel: invoice.reminderLevel,
    lastReminderAt: invoice.lastReminderAt ? invoice.lastReminderAt.toISOString() : null,
    totalCents: invoice.totalCents,
    items: invoice.items.map(toInvoiceItemDto),
  };
}

export function toAiDraftDto(draft: AiDraft): AiDraftDto {
  const content = JSON.parse(decryptField(draft.contentEnc)) as LetterDraftContent | NoteDraftContent;
  return {
    id: draft.id,
    organizationId: draft.organizationId,
    caseId: draft.caseId,
    patientId: draft.patientId,
    type: draft.type,
    status: draft.status,
    content,
    createdByUserId: draft.createdByUserId,
    createdAt: draft.createdAt.toISOString(),
    updatedAt: draft.updatedAt.toISOString(),
    appliedAt: draft.appliedAt ? draft.appliedAt.toISOString() : null,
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
