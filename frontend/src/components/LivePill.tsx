import { useQuery } from "@tanstack/react-query";
import { listAppointments } from "../api/appointments.js";

function formatMinutesUntil(startTime: string): string {
  const diffMs = new Date(startTime).getTime() - Date.now();
  const diffMin = Math.round(diffMs / 60000);
  if (diffMin <= 0) return "läuft jetzt";
  if (diffMin < 60) return `in ${diffMin} Min.`;
  const hours = Math.floor(diffMin / 60);
  return `in ${hours} Std.`;
}

export function LivePill() {
  const now = new Date();
  const in2h = new Date(now.getTime() + 2 * 60 * 60 * 1000);

  const { data } = useQuery({
    queryKey: ["live-pill-appointments"],
    queryFn: () => listAppointments({ from: now.toISOString(), to: in2h.toISOString() }),
    refetchInterval: 60_000,
  });

  const next = data
    ?.filter((a) => a.status !== "CANCELLED")
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime())[0];

  if (!next) {
    return (
      <div className="live-pill">
        <span className="live-pill-dot" />
        Keine anstehenden Termine
      </div>
    );
  }

  return (
    <div className="live-pill">
      <span className="live-pill-dot" />
      {next.title} · {formatMinutesUntil(next.startTime)}
    </div>
  );
}
