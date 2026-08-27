import type { FastifyInstance } from "fastify";
import type {
  DoctorUtilizationEntry,
  RevenueByPeriodEntry,
  StatsOverview,
  TopGoaeCodeEntry,
} from "@pulse/shared";
import { prisma } from "../../lib/prisma.js";

interface DateRange {
  from: Date;
  to: Date;
}

function parseRange(query: unknown): DateRange | { error: string } {
  const { from, to } = query as { from?: string; to?: string };
  if (!from || !to) {
    return { error: "from and to query params are required" };
  }
  const fromDate = new Date(from);
  const toDate = new Date(to);
  if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime()) || fromDate >= toDate) {
    return { error: "from must be a valid date before to" };
  }
  return { from: fromDate, to: toDate };
}

function truncatePeriod(date: Date, granularity: "day" | "week" | "month"): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  if (granularity === "month") {
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;
  }
  if (granularity === "week") {
    const day = (d.getUTCDay() + 6) % 7; // 0 = Monday
    d.setUTCDate(d.getUTCDate() - day);
  }
  return d.toISOString().slice(0, 10);
}

export default async function statsRoutes(fastify: FastifyInstance) {
  fastify.addHook("preHandler", fastify.authenticate);
  fastify.addHook("preHandler", fastify.requirePermission("stats:read"));

  // GET /api/stats/overview?from=&to=
  fastify.get("/api/stats/overview", async (request, reply) => {
    const { organizationId } = request.user;
    const range = parseRange(request.query);
    if ("error" in range) {
      return reply.code(400).send({ error: "ValidationError", details: range.error });
    }

    const [revenue, outstanding, appointmentCount, newPatientCount] = await Promise.all([
      prisma.invoice.aggregate({
        where: { organizationId, status: "PAID", paidAt: { gte: range.from, lt: range.to } },
        _sum: { totalCents: true },
      }),
      prisma.invoice.aggregate({
        where: {
          organizationId,
          status: { in: ["SENT", "OVERDUE"] },
          issuedAt: { gte: range.from, lt: range.to },
        },
        _sum: { totalCents: true },
      }),
      prisma.appointment.count({
        where: { organizationId, status: { not: "CANCELLED" }, startTime: { gte: range.from, lt: range.to } },
      }),
      prisma.patient.count({
        where: { organizationId, deletedAt: null, createdAt: { gte: range.from, lt: range.to } },
      }),
    ]);

    const overview: StatsOverview = {
      revenueCents: revenue._sum.totalCents ?? 0,
      outstandingCents: outstanding._sum.totalCents ?? 0,
      appointmentCount,
      newPatientCount,
    };
    return overview;
  });

  // GET /api/stats/revenue-by-period?from=&to=&granularity=day|week|month
  fastify.get("/api/stats/revenue-by-period", async (request, reply) => {
    const { organizationId } = request.user;
    const range = parseRange(request.query);
    if ("error" in range) {
      return reply.code(400).send({ error: "ValidationError", details: range.error });
    }
    const { granularity } = request.query as { granularity?: string };
    const g = granularity === "week" || granularity === "month" ? granularity : "day";

    const invoices = await prisma.invoice.findMany({
      where: { organizationId, status: "PAID", paidAt: { gte: range.from, lt: range.to } },
      select: { paidAt: true, totalCents: true },
    });

    const buckets = new Map<string, number>();
    for (const invoice of invoices) {
      const key = truncatePeriod(invoice.paidAt!, g);
      buckets.set(key, (buckets.get(key) ?? 0) + invoice.totalCents);
    }

    const entries: RevenueByPeriodEntry[] = Array.from(buckets.entries())
      .map(([periodStart, revenueCents]) => ({ periodStart, revenueCents }))
      .sort((a, b) => a.periodStart.localeCompare(b.periodStart));

    return entries;
  });

  // GET /api/stats/top-goae-codes?from=&to=&limit=
  fastify.get("/api/stats/top-goae-codes", async (request, reply) => {
    const { organizationId } = request.user;
    const range = parseRange(request.query);
    if ("error" in range) {
      return reply.code(400).send({ error: "ValidationError", details: range.error });
    }
    const { limit } = request.query as { limit?: string };
    const take = Math.min(Math.max(Number(limit) || 10, 1), 50);

    const items = await prisma.invoiceItem.findMany({
      where: {
        invoice: {
          organizationId,
          status: { notIn: ["DRAFT", "CANCELLED"] },
          issuedAt: { gte: range.from, lt: range.to },
        },
      },
      include: { goaeCode: true },
    });

    const byCode = new Map<string, TopGoaeCodeEntry>();
    for (const item of items) {
      const existing = byCode.get(item.goaeCodeId);
      if (existing) {
        existing.count += item.quantity;
        existing.revenueCents += item.amountCents;
      } else {
        byCode.set(item.goaeCodeId, {
          code: item.goaeCode.code,
          description: item.goaeCode.description,
          count: item.quantity,
          revenueCents: item.amountCents,
        });
      }
    }

    const entries = Array.from(byCode.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, take);

    return entries;
  });

  // GET /api/stats/utilization-by-doctor?from=&to=
  fastify.get("/api/stats/utilization-by-doctor", async (request, reply) => {
    const { organizationId } = request.user;
    const range = parseRange(request.query);
    if ("error" in range) {
      return reply.code(400).send({ error: "ValidationError", details: range.error });
    }

    const appointments = await prisma.appointment.findMany({
      where: { organizationId, status: { not: "CANCELLED" }, startTime: { gte: range.from, lt: range.to } },
      include: { doctor: { select: { id: true, firstName: true, lastName: true } } },
    });

    const byDoctor = new Map<string, DoctorUtilizationEntry>();
    for (const appointment of appointments) {
      const minutes = Math.round((appointment.endTime.getTime() - appointment.startTime.getTime()) / 60000);
      const existing = byDoctor.get(appointment.doctorId);
      if (existing) {
        existing.appointmentCount += 1;
        existing.bookedMinutes += minutes;
      } else {
        byDoctor.set(appointment.doctorId, {
          doctorId: appointment.doctorId,
          doctorName: `${appointment.doctor.firstName} ${appointment.doctor.lastName}`,
          appointmentCount: 1,
          bookedMinutes: minutes,
        });
      }
    }

    const entries = Array.from(byDoctor.values()).sort((a, b) => b.bookedMinutes - a.bookedMinutes);
    return entries;
  });
}
