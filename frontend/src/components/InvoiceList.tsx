import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Invoice } from "@pulse/shared";
import * as invoicesApi from "../api/invoices.js";
import { useAuth } from "../context/AuthContext.js";

const STATUS_LABELS: Record<string, string> = {
  DRAFT: "Entwurf",
  SENT: "Versendet",
  PAID: "Bezahlt",
  OVERDUE: "Überfällig",
  CANCELLED: "Storniert",
};

function formatCents(cents: number): string {
  return (cents / 100).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";
}

export function InvoiceList({ caseId }: { caseId: string }) {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();

  const { data: invoices } = useQuery({
    queryKey: ["invoices", "case", caseId],
    queryFn: () => invoicesApi.listInvoices({ caseId }),
    enabled: hasPermission("invoices:read"),
  });

  const statusMutation = useMutation({
    mutationFn: (vars: { id: string; status: Invoice["status"] }) =>
      invoicesApi.updateInvoice(vars.id, { status: vars.status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["invoices", "case", caseId] }),
  });

  const remindMutation = useMutation({
    mutationFn: invoicesApi.remindInvoice,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["invoices", "case", caseId] }),
  });

  if (!hasPermission("invoices:read")) {
    return null;
  }

  const canWrite = hasPermission("invoices:write");

  return (
    <div>
      {invoices?.length === 0 && <div className="empty-state">Keine Rechnungen für diesen Fall.</div>}
      {invoices?.map((invoice) => (
        <div key={invoice.id} className="card" style={{ marginBottom: 10 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div>
              <strong>{invoice.invoiceNumber}</strong>
              <div className="patient-meta">
                {STATUS_LABELS[invoice.status] ?? invoice.status} · {formatCents(invoice.totalCents)}
                {invoice.dueAt ? ` · fällig ${new Date(invoice.dueAt).toLocaleDateString("de-DE")}` : ""}
                {invoice.reminderLevel > 0 ? ` · ${invoice.reminderLevel}. Mahnung` : ""}
              </div>
            </div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
              <button
                className="btn btn-secondary"
                onClick={() => invoicesApi.downloadInvoiceFile(invoice.id, "pdf", `${invoice.invoiceNumber}.pdf`)}
              >
                PDF
              </button>
              <button
                className="btn btn-secondary"
                onClick={() => invoicesApi.downloadInvoiceFile(invoice.id, "padnext", `${invoice.invoiceNumber}.xml`)}
              >
                PADneXt
              </button>
              {canWrite && invoice.status === "DRAFT" && (
                <button className="btn btn-primary" onClick={() => statusMutation.mutate({ id: invoice.id, status: "SENT" })}>
                  Versenden
                </button>
              )}
              {canWrite && (invoice.status === "SENT" || invoice.status === "OVERDUE") && (
                <>
                  <button className="btn btn-secondary" onClick={() => remindMutation.mutate(invoice.id)}>
                    Mahnen
                  </button>
                  <button className="btn btn-primary" onClick={() => statusMutation.mutate({ id: invoice.id, status: "PAID" })}>
                    Als bezahlt markieren
                  </button>
                </>
              )}
              {canWrite && invoice.status !== "PAID" && invoice.status !== "CANCELLED" && (
                <button className="btn btn-danger" onClick={() => statusMutation.mutate({ id: invoice.id, status: "CANCELLED" })}>
                  Stornieren
                </button>
              )}
            </div>
          </div>
          <div style={{ marginTop: 10 }}>
            {invoice.items.map((item) => (
              <div key={item.id} className="patient-meta" style={{ display: "flex", justifyContent: "space-between" }}>
                <span>
                  Ziffer {item.goaeCode.code} · {item.goaeCode.description} (×{item.quantity}, Faktor {item.factor})
                </span>
                <span>{formatCents(item.amountCents)}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
