import { PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/lib/auth.js";
import { encryptNullable } from "../src/lib/crypto.js";
import { ensurePermissionsSeeded, seedDefaultRolesForOrganization } from "../src/lib/rbac.js";

const prisma = new PrismaClient();

async function main() {
  await ensurePermissionsSeeded();

  const organization = await prisma.organization.create({
    data: { name: "Privatpraxis Dr. Musterfrau" },
  });

  const doctor = await prisma.user.create({
    data: {
      organizationId: organization.id,
      email: "admin@pulse-demo.local",
      passwordHash: await hashPassword("ChangeMe123!"),
      firstName: "Anna",
      lastName: "Musterfrau",
      role: "ADMIN",
    },
  });

  const roleIdByName = await prisma.$transaction((tx) => seedDefaultRolesForOrganization(tx, organization.id));
  await prisma.userRole.create({ data: { userId: doctor.id, roleId: roleIdByName["Admin"] } });

  const patient = await prisma.patient.create({
    data: {
      organizationId: organization.id,
      firstName: "Max",
      lastName: "Mustermann",
      dateOfBirth: new Date("1985-04-12"),
      sex: "MALE",
      phone: "+49 30 1234567",
      email: "max.mustermann@example.com",
      allergiesEnc: encryptNullable("Penicillin"),
      notesEnc: encryptNullable("Bevorzugt Termine am Vormittag."),
      isFavorite: true,
    },
  });

  await prisma.case.create({
    data: {
      organizationId: organization.id,
      patientId: patient.id,
      title: "Vorsorgeuntersuchung 2026",
    },
  });

  console.log(`Seeded organization "${organization.name}" with login admin@pulse-demo.local / ChangeMe123! (doctor id: ${doctor.id})`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
