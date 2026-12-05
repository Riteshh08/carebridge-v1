import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { StatusBadge } from '../components/StatusBadge';
import { adminFetch, formatInr, formatIstDateTime } from '../lib/api';

interface OverviewResponse {
  kpis: {
    activeFamilies: number;
    verifiedAssociates: number;
    upcomingVisitsThisWeek: number;
    pendingAssignments: number;
    openSosAlerts: number;
    pendingAiSummaries: number;
    monthlyRevenueInr: number;
  };
  todaysVisits: Array<{
    id: string;
    status: string;
    slotWindow: string;
    scheduledDate: string;
    familyMember: { id: string; fullName: string };
    associate?: { user: { fullName: string } } | null;
    booking: { bookingNumber: string; status: string };
  }>;
  recentAuditLogs: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string;
    actorRole: string | null;
    createdAt: string;
  }>;
}

export function OverviewPage() {
  useEffect(() => {
    document.title = 'Overview | CareBridge Ops';
  }, []);

  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-overview'],
    queryFn: () => adminFetch<OverviewResponse>('/admin/overview'),
    refetchInterval: 30_000,
  });

  if (isLoading) {
    return <p className="text-sm text-slate-600">Loading live Pune operations metrics...</p>;
  }

  if (error || !data) {
    return (
      <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
        {error instanceof Error ? error.message : 'Failed to load overview metrics'}
      </div>
    );
  }

  const cards = [
    { label: 'Active Families', value: data.kpis.activeFamilies, tone: 'text-slate-900' },
    { label: 'Verified Associates', value: data.kpis.verifiedAssociates, tone: 'text-brand-700' },
    { label: 'Visits This Week', value: data.kpis.upcomingVisitsThisWeek, tone: 'text-sky-700' },
    { label: 'Pending Assignments', value: data.kpis.pendingAssignments, tone: 'text-amber-700' },
    { label: 'Open SOS Alerts', value: data.kpis.openSosAlerts, tone: 'text-rose-700' },
    { label: 'AI Summaries Queue', value: data.kpis.pendingAiSummaries, tone: 'text-indigo-700' },
    {
      label: 'Monthly Revenue (INR)',
      value: formatInr(data.kpis.monthlyRevenueInr),
      tone: 'text-emerald-700',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Pune Operations Overview</h1>
        <p className="text-sm text-slate-500">Live KPIs, today&apos;s scheduled visits, and governance activity</p>
      </div>

      <section aria-label="Key Performance Indicators" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{c.label}</p>
            <p className={`mt-2 text-2xl font-bold ${c.tone}`}>{c.value}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-3">
        <section className="xl:col-span-2">
          <h2 className="mb-3 text-lg font-semibold text-slate-900">Today&apos;s Visit Timeline</h2>
          <div tabIndex={0} role="region" aria-labelledby="today-visits-caption" className="table-wrapper">
            <table className="cb-table">
              <caption id="today-visits-caption" className="visually-hidden">
                Today&apos;s scheduled eldercare visits in Pune
              </caption>
              <thead>
                <tr>
                  <th scope="col">Booking</th>
                  <th scope="col">Elder</th>
                  <th scope="col">Associate</th>
                  <th scope="col">Slot</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.todaysVisits.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center text-slate-500">
                      No visits scheduled for today.
                    </td>
                  </tr>
                ) : (
                  data.todaysVisits.map((v) => (
                    <tr key={v.id}>
                      <th scope="row" className="font-mono text-xs text-slate-700">
                        {v.booking.bookingNumber}
                      </th>
                      <td data-label="Elder" className="font-medium text-slate-900">
                        {v.familyMember.fullName}
                      </td>
                      <td data-label="Associate">{v.associate?.user.fullName ?? 'Unassigned'}</td>
                      <td data-label="Slot">{v.slotWindow.replaceAll('_', ' ')}</td>
                      <td data-label="Status">
                        <StatusBadge status={v.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <h2 className="mb-3 text-lg font-semibold text-slate-900">Recent Audit Activity</h2>
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            {data.recentAuditLogs.length === 0 ? (
              <p className="text-sm text-slate-500">No audit entries recorded yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {data.recentAuditLogs.map((log) => (
                  <li key={log.id} className="py-2.5 text-xs">
                    <p className="font-semibold text-slate-800">{log.action}</p>
                    <p className="text-slate-500">
                      {log.entityType} · {log.actorRole ?? 'SYSTEM'} · {formatIstDateTime(log.createdAt)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
