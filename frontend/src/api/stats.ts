import type { DoctorUtilizationEntry, RevenueByPeriodEntry, StatsOverview, TopGoaeCodeEntry } from "@pulse/shared";
import { apiFetch } from "./client.js";

export interface StatsRange {
  from: string;
  to: string;
}

function toQuery(range: StatsRange, extra: Record<string, string> = {}): string {
  const params = new URLSearchParams({ from: range.from, to: range.to, ...extra });
  return params.toString();
}

export function getOverview(range: StatsRange) {
  return apiFetch<StatsOverview>(`/stats/overview?${toQuery(range)}`);
}

export function getRevenueByPeriod(range: StatsRange, granularity: "day" | "week" | "month" = "day") {
  return apiFetch<RevenueByPeriodEntry[]>(`/stats/revenue-by-period?${toQuery(range, { granularity })}`);
}

export function getTopGoaeCodes(range: StatsRange, limit = 10) {
  return apiFetch<TopGoaeCodeEntry[]>(`/stats/top-goae-codes?${toQuery(range, { limit: String(limit) })}`);
}

export function getUtilizationByDoctor(range: StatsRange) {
  return apiFetch<DoctorUtilizationEntry[]>(`/stats/utilization-by-doctor?${toQuery(range)}`);
}
