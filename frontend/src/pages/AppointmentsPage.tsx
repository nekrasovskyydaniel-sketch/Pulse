import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Appointment } from "@pulse/shared";
import * as appointmentsApi from "../api/appointments.js";
import * as patientsApi from "../api/patients.js";
import * as usersApi from "../api/users.js";
import { AppointmentFormModal } from "../components/AppointmentFormModal.js";

const BUSINESS_START_HOUR = 7;
const BUSINESS_END_HOUR = 19;
const PX_PER_HOUR = 60;
const DAY_LABELS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];

function startOfWeek(date: Date): Date {
  const d = new Date(date);
  const day = (d.getDay() + 6) % 7; // 0 = Monday
  d.setDate(d.getDate() - day);
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function offsetPx(time: Date): number {
  const hours = time.getHours() + time.getMinutes() / 60;
  return (hours - BUSINESS_START_HOUR) * PX_PER_HOUR;
}

export function AppointmentsPage() {
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()));
  const [editing, setEditing] = useState<Appointment | null>(null);
  const [creatingAt, setCreatingAt] = useState<Date | null>(null);
  const queryClient = useQueryClient();

  const weekEnd = addDays(weekStart, 7);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);
  const hours = useMemo(
    () => Array.from({ length: BUSINESS_END_HOUR - BUSINESS_START_HOUR + 1 }, (_, i) => BUSINESS_START_HOUR + i),
    [],
  );

  const { data: appointments } = useQuery({
    queryKey: ["appointments", weekStart.toISOString()],
    queryFn: () => appointmentsApi.listAppointments({ from: weekStart.toISOString(), to: weekEnd.toISOString() }),
  });

  const { data: patients } = useQuery({ queryKey: ["patients", "", false], queryFn: () => patientsApi.listPatients() });
  const { data: doctors } = useQuery({ queryKey: ["users"], queryFn: usersApi.listUsers });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["appointments"] });

  const createMutation = useMutation({
    mutationFn: (vars: { input: Parameters<typeof appointmentsApi.createAppointment>[0]; force: boolean }) =>
      appointmentsApi.createAppointment(vars.input, vars.force),
    onSuccess: invalidate,
  });

  const updateMutation = useMutation({
    mutationFn: (vars: { id: string; input: Parameters<typeof appointmentsApi.updateAppointment>[1]; force: boolean }) =>
      appointmentsApi.updateAppointment(vars.id, vars.input, vars.force),
    onSuccess: invalidate,
  });

  const cancelMutation = useMutation({
    mutationFn: appointmentsApi.cancelAppointment,
    onSuccess: invalidate,
  });

  function appointmentsForDay(day: Date): Appointment[] {
    return (appointments ?? []).filter((a) => {
      const start = new Date(a.startTime);
      return start.toDateString() === day.toDateString();
    });
  }

  return (
    <div>
      <div className="page-header">
        <h1 className="page-title">Termine</h1>
      </div>

      <div className="calendar-toolbar">
        <button className="btn btn-secondary" onClick={() => setWeekStart(addDays(weekStart, -7))}>
          ← Vorherige Woche
        </button>
        <button className="btn btn-secondary" onClick={() => setWeekStart(startOfWeek(new Date()))}>
          Heute
        </button>
        <button className="btn btn-secondary" onClick={() => setWeekStart(addDays(weekStart, 7))}>
          Nächste Woche →
        </button>
        <div className="patient-meta">
          {weekStart.toLocaleDateString("de-DE")} – {addDays(weekStart, 6).toLocaleDateString("de-DE")}
        </div>
      </div>

      <div className="calendar">
        <div className="calendar-header">
          <div className="calendar-header-spacer" />
          {days.map((day, i) => (
            <div key={i} className="calendar-header-cell">
              {DAY_LABELS[i]} {day.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" })}
            </div>
          ))}
        </div>
        <div className="calendar-body">
          <div className="calendar-time-column" style={{ height: hours.length * PX_PER_HOUR }}>
            {hours.map((h) => (
              <div key={h} className="calendar-time-label" style={{ top: (h - BUSINESS_START_HOUR) * PX_PER_HOUR }}>
                {String(h).padStart(2, "0")}:00
              </div>
            ))}
          </div>
          {days.map((day, i) => (
            <div
              key={i}
              className="calendar-day-column"
              style={{ height: hours.length * PX_PER_HOUR }}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const offsetY = e.clientY - rect.top;
                const hoursFromStart = Math.round((offsetY / PX_PER_HOUR) * 2) / 2; // snap to 30 min
                const clicked = new Date(day);
                clicked.setHours(BUSINESS_START_HOUR, 0, 0, 0);
                clicked.setMinutes(clicked.getMinutes() + hoursFromStart * 60);
                setCreatingAt(clicked);
              }}
            >
              {appointmentsForDay(day).map((a) => {
                const start = new Date(a.startTime);
                const end = new Date(a.endTime);
                const top = offsetPx(start);
                const height = Math.max(offsetPx(end) - top, 18);
                return (
                  <div
                    key={a.id}
                    className={`appointment-block status-${a.status}`}
                    style={{ top, height }}
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditing(a);
                    }}
                    title={a.title}
                  >
                    {start.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })} {a.title}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {(creatingAt || editing) && patients && doctors && (
        <AppointmentFormModal
          patients={patients}
          doctors={doctors}
          initial={editing ?? undefined}
          defaultStart={creatingAt ?? undefined}
          onClose={() => {
            setCreatingAt(null);
            setEditing(null);
          }}
          onSubmit={async (input, force) => {
            if (editing) {
              const { patientId: _patientId, ...updateInput } = input;
              await updateMutation.mutateAsync({ id: editing.id, input: updateInput, force });
            } else {
              await createMutation.mutateAsync({ input: { ...input, status: "SCHEDULED" }, force });
            }
          }}
          onCancelAppointment={editing ? () => cancelMutation.mutateAsync(editing.id) : undefined}
        />
      )}
    </div>
  );
}
