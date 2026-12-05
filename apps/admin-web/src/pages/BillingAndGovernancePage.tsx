import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { StatusBadge } from '../components/StatusBadge';
import { adminFetch, formatInr, formatIstDateTime } from '../lib/api';

export function BillingAndGovernancePage() {
  const [tab, setTab] = useState<'PAYMENTS' | 'INVOICES' | 'BROADCAST' | 'AUDIT'>('PAYMENTS');
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastBody, setBroadcastBody] = useState('');
  const [broadcastRole, setBroadcastRole] = useState('');
  const [broadcastStatus, setBroadcastStatus] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Billing & Governance | CareBridge Ops';
  }, []);

  const { data: payments } = useQuery({
    queryKey: ['admin-payments'],
    queryFn: () => adminFetch<{ items: Array<any> }>('/payments', { query: { limit: 50 } }),
  });

  const { data: invoices } = useQuery({
    queryKey: ['admin-invoices'],
    queryFn: () => adminFetch<{ items: Array<any> }>('/invoices', { query: { limit: 50 } }),
  });

  const { data: auditLogs } = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: () => adminFetch<{ items: Array<any> }>('/admin/audit-logs', { query: { limit: 50 } }),
  });

  const broadcastMutation = useMutation({
    mutationFn: () =>
      adminFetch<{ recipientCount: number }>('/admin/notifications/broadcast', {
        method: 'POST',
        body: {
          title: broadcastTitle,
          body: broadcastBody,
          targetRole: broadcastRole || undefined,
        },
      }),
    onSuccess: (res) => {
      setBroadcastStatus(`Sent notification to ${res.recipientCount} active users.`);
      setBroadcastTitle('');
      setBroadcastBody('');
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Billing, Broadcasts & Audit Governance</h1>
          <p className="text-sm text-slate-500">
            Razorpay transactions, GST invoices (SAC 999319), announcements, and immutable AuditLog.
          </p>
        </div>

        <div role="tablist" aria-label="Billing and Governance Tabs" className="flex flex-wrap rounded-lg border border-slate-200 bg-white p-1">
          {(['PAYMENTS', 'INVOICES', 'BROADCAST', 'AUDIT'] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                tab === t ? 'bg-brand-700 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {tab === 'PAYMENTS' && (
        <div tabIndex={0} role="region" aria-labelledby="payments-caption" className="table-wrapper">
          <table className="cb-table">
            <caption id="payments-caption" className="visually-hidden">Razorpay payments ledger</caption>
            <thead>
              <tr>
                <th scope="col">Order ID</th>
                <th scope="col">Payment ID</th>
                <th scope="col">Amount</th>
                <th scope="col">Status</th>
                <th scope="col">Paid At</th>
              </tr>
            </thead>
            <tbody>
              {(payments?.items ?? []).map((p) => (
                <tr key={p.id}>
                  <th scope="row" className="font-mono text-xs">{p.gatewayOrderId}</th>
                  <td data-label="Payment ID" className="font-mono text-xs">{p.gatewayPaymentId ?? '—'}</td>
                  <td data-label="Amount" className="font-semibold">{formatInr(p.amount)}</td>
                  <td data-label="Status"><StatusBadge status={p.status} /></td>
                  <td data-label="Paid At" className="text-xs">{formatIstDateTime(p.paidAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'INVOICES' && (
        <div tabIndex={0} role="region" aria-labelledby="invoices-caption" className="table-wrapper">
          <table className="cb-table">
            <caption id="invoices-caption" className="visually-hidden">GST Invoices</caption>
            <thead>
              <tr>
                <th scope="col">Invoice #</th>
                <th scope="col">Subtotal</th>
                <th scope="col">CGST + SGST</th>
                <th scope="col">Total (INR)</th>
                <th scope="col">SAC / GSTIN</th>
                <th scope="col">Issued</th>
              </tr>
            </thead>
            <tbody>
              {(invoices?.items ?? []).map((inv) => (
                <tr key={inv.id}>
                  <th scope="row" className="font-mono text-xs">{inv.invoiceNumber}</th>
                  <td data-label="Subtotal">{formatInr(inv.subtotalAmount)}</td>
                  <td data-label="CGST + SGST" className="text-xs">
                    {formatInr(inv.cgstAmount)} + {formatInr(inv.sgstAmount)}
                  </td>
                  <td data-label="Total" className="font-semibold">{formatInr(inv.totalAmount)}</td>
                  <td data-label="SAC / GSTIN" className="font-mono text-xs">
                    SAC {inv.sacCode} · {inv.carebridgeGstin}
                  </td>
                  <td data-label="Issued" className="text-xs">{formatIstDateTime(inv.issuedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'BROADCAST' && (
        <section className="max-w-xl rounded-xl border border-slate-200 bg-white p-6">
          <h2 className="text-lg font-semibold text-slate-900">Send Operational Broadcast</h2>
          {broadcastStatus && (
            <p role="status" aria-live="polite" className="mt-3 rounded bg-emerald-50 p-3 text-sm text-emerald-800">
              {broadcastStatus}
            </p>
          )}
          <form
            className="mt-4 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              broadcastMutation.mutate();
            }}
          >
            <div>
              <label htmlFor="bc-role" className="block text-xs font-medium text-slate-700">Audience</label>
              <select
                id="bc-role"
                value={broadcastRole}
                onChange={(e) => setBroadcastRole(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">All Active Users</option>
                <option value="CUSTOMER">Customers (Families)</option>
                <option value="ASSOCIATE">Care Associates</option>
              </select>
            </div>
            <div>
              <label htmlFor="bc-title" className="block text-xs font-medium text-slate-700">Title</label>
              <input
                id="bc-title"
                required
                minLength={3}
                value={broadcastTitle}
                onChange={(e) => setBroadcastTitle(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="bc-body" className="block text-xs font-medium text-slate-700">Message</label>
              <textarea
                id="bc-body"
                required
                minLength={5}
                rows={3}
                value={broadcastBody}
                onChange={(e) => setBroadcastBody(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={broadcastMutation.isPending}
              className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white"
            >
              Send Broadcast
            </button>
          </form>
        </section>
      )}

      {tab === 'AUDIT' && (
        <div tabIndex={0} role="region" aria-labelledby="audit-caption" className="table-wrapper">
          <table className="cb-table">
            <caption id="audit-caption" className="visually-hidden">Immutable Audit Logs</caption>
            <thead>
              <tr>
                <th scope="col">Timestamp (IST)</th>
                <th scope="col">Action</th>
                <th scope="col">Entity</th>
                <th scope="col">Actor Role</th>
                <th scope="col">Request ID</th>
              </tr>
            </thead>
            <tbody>
              {(auditLogs?.items ?? []).map((log) => (
                <tr key={log.id}>
                  <th scope="row" className="text-xs font-normal text-slate-600">
                    {formatIstDateTime(log.createdAt)}
                  </th>
                  <td data-label="Action" className="font-mono text-xs font-semibold text-slate-800">
                    {log.action}
                  </td>
                  <td data-label="Entity" className="text-xs">
                    {log.entityType} ({String(log.entityId).slice(0, 8)}…)
                  </td>
                  <td data-label="Actor Role" className="text-xs">{log.actorRole ?? 'SYSTEM'}</td>
                  <td data-label="Request ID" className="font-mono text-[11px] text-slate-500">
                    {log.requestId ?? '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
