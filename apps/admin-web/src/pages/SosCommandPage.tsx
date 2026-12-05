import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ModalDialog } from '../components/ModalDialog';
import { StatusBadge } from '../components/StatusBadge';
import { adminFetch, formatIstDateTime } from '../lib/api';

interface SosRow {
  id: string;
  severity: string;
  status: string;
  reason: string;
  latitude?: string | null;
  longitude?: string | null;
  triggeredAt: string;
  resolutionNotes?: string | null;
  familyMember: {
    fullName: string;
    localEmergencyContactName: string;
    localEmergencyContactPhone: string;
  };
  notifications: Array<{
    id: string;
    channel: string;
    targetRole: string;
    recipientMasked: string;
    deliveryStatus: string;
  }>;
  acknowledgements: Array<{ id: string; note?: string | null; acknowledgedAt: string }>;
}

export function SosCommandPage() {
  const qc = useQueryClient();
  const [resolveTarget, setResolveTarget] = useState<SosRow | null>(null);
  const [resolutionStatus, setResolutionStatus] = useState<'RESOLVED' | 'FALSE_ALARM'>('RESOLVED');
  const [resolutionNotes, setResolutionNotes] = useState('');

  useEffect(() => {
    document.title = 'SOS Command Center | CareBridge Ops';
  }, []);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-sos-list'],
    queryFn: () => adminFetch<{ items: SosRow[] }>('/sos', { query: { limit: 50 } }),
    refetchInterval: 10_000,
  });

  const ackMutation = useMutation({
    mutationFn: (sosId: string) =>
      adminFetch(`/sos/${sosId}/acknowledge`, {
        method: 'POST',
        body: { note: 'Acknowledged by Pune Ops Console' },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-sos-list'] });
    },
  });

  const resolveMutation = useMutation({
    mutationFn: () =>
      adminFetch(`/sos/${resolveTarget!.id}/resolve`, {
        method: 'POST',
        body: { status: resolutionStatus, resolutionNotes },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-sos-list'] });
      void qc.invalidateQueries({ queryKey: ['sos-open-banner'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
      setResolveTarget(null);
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">SOS Command Center</h1>
        <p className="text-sm text-slate-500">
          Real-time emergency escalation monitor (auto-refreshes every 10 seconds). Always dial 112 in life-threatening emergencies.
        </p>
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading SOS events...</p>
      ) : (data?.items ?? []).length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          No SOS events recorded.
        </div>
      ) : (
        <div className="space-y-4">
          {(data?.items ?? []).map((sos) => {
            const isClosed = sos.status === 'RESOLVED' || sos.status === 'FALSE_ALARM';
            return (
              <article
                key={sos.id}
                className={`rounded-xl border p-5 shadow-sm ${
                  isClosed ? 'border-slate-200 bg-white' : 'border-rose-300 bg-rose-50/40'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={sos.severity} />
                      <StatusBadge status={sos.status} />
                      <span className="text-xs text-slate-500">
                        {formatIstDateTime(sos.triggeredAt)}
                      </span>
                    </div>
                    <h2 className="mt-2 text-lg font-bold text-slate-900">
                      {sos.familyMember.fullName}
                    </h2>
                    <p className="mt-1 text-sm text-slate-800">{sos.reason}</p>
                    <p className="mt-1 text-xs text-slate-600">
                      Local Emergency Contact: <strong>{sos.familyMember.localEmergencyContactName}</strong> (
                      {sos.familyMember.localEmergencyContactPhone})
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {sos.latitude && sos.longitude && (
                      <a
                        href={`https://maps.google.com/?q=${sos.latitude},${sos.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <MapPin className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
                        Open GPS Map
                      </a>
                    )}
                    {!isClosed && (
                      <>
                        <button
                          type="button"
                          onClick={() => ackMutation.mutate(sos.id)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                        >
                          Acknowledge ({sos.acknowledgements.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResolveTarget(sos);
                            setResolutionNotes('');
                          }}
                          className="rounded-lg bg-rose-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-800"
                        >
                          Resolve SOS
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-4 border-t border-slate-200 pt-3">
                  <p className="text-xs font-semibold text-slate-600">
                    Multi-Channel Escalation Trail ({sos.notifications.length} dispatches)
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {sos.notifications.map((n) => (
                      <span
                        key={n.id}
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-700"
                      >
                        {n.targetRole} · {n.channel} · {n.recipientMasked} ({n.deliveryStatus})
                      </span>
                    ))}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ModalDialog
        open={Boolean(resolveTarget)}
        onClose={() => setResolveTarget(null)}
        title={`Resolve SOS — ${resolveTarget?.familyMember.fullName ?? ''}`}
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            resolveMutation.mutate();
          }}
        >
          <div>
            <label htmlFor="sos-res-status" className="block text-xs font-medium text-slate-700">
              Resolution Outcome
            </label>
            <select
              id="sos-res-status"
              value={resolutionStatus}
              onChange={(e) => setResolutionStatus(e.target.value as 'RESOLVED' | 'FALSE_ALARM')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="RESOLVED">RESOLVED</option>
              <option value="FALSE_ALARM">FALSE_ALARM</option>
            </select>
          </div>
          <div>
            <label htmlFor="sos-res-notes" className="block text-xs font-medium text-slate-700">
              Resolution Notes
            </label>
            <textarea
              id="sos-res-notes"
              required
              minLength={5}
              rows={3}
              value={resolutionNotes}
              onChange={(e) => setResolutionNotes(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={resolveMutation.isPending}
            className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white"
          >
            Close SOS Event
          </button>
        </form>
      </ModalDialog>
    </div>
  );
}
