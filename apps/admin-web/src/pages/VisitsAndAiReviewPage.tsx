import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ModalDialog } from '../components/ModalDialog';
import { StatusBadge } from '../components/StatusBadge';
import { adminFetch, formatIstDateTime } from '../lib/api';

interface VisitRow {
  id: string;
  status: string;
  scheduledDate: string;
  slotWindow: string;
  checkedInAt?: string | null;
  checkedOutAt?: string | null;
  version: number;
  familyMember: { fullName: string };
  associate?: { user: { fullName: string } } | null;
  booking: {
    bookingNumber: string;
    address: { locality: string; latitude: string; longitude: string };
  };
}

interface PendingAiSummary {
  id: string;
  visitId: string;
  summaryText: string;
  highlightsJson: string[];
  followUpObservationsJson: string[];
  disclaimerLabel: string;
  createdAt: string;
  visit: {
    scheduledDate: string;
    familyMember: { fullName: string };
    associate?: { user: { fullName: string } } | null;
  };
}

export function VisitsAndAiReviewPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'VISITS' | 'AI_QUEUE'>('VISITS');
  const [overrideVisit, setOverrideVisit] = useState<VisitRow | null>(null);
  const [overrideReason, setOverrideReason] = useState('');
  const [overrideEventType, setOverrideEventType] = useState<'CHECK_IN' | 'CHECK_OUT'>('CHECK_IN');
  const [handoverNote, setHandoverNote] = useState('');

  const [reviewItem, setReviewItem] = useState<PendingAiSummary | null>(null);
  const [editedText, setEditedText] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');

  useEffect(() => {
    document.title = 'Visits & AI Review | CareBridge Ops';
  }, []);

  const { data: visitsData } = useQuery({
    queryKey: ['admin-visits'],
    queryFn: () => adminFetch<{ items: VisitRow[] }>('/visits', { query: { limit: 50 } }),
  });

  const { data: aiQueue } = useQuery({
    queryKey: ['admin-ai-queue'],
    queryFn: () => adminFetch<PendingAiSummary[]>('/admin/ai-summaries/pending'),
  });

  const overrideMutation = useMutation({
    mutationFn: () =>
      adminFetch(`/admin/visits/${overrideVisit!.id}/geofence-override`, {
        method: 'POST',
        body: {
          eventType: overrideEventType,
          expectedVersion: overrideVisit!.version,
          latitude: Number(overrideVisit!.booking.address.latitude),
          longitude: Number(overrideVisit!.booking.address.longitude),
          overrideReason,
          ...(overrideEventType === 'CHECK_OUT' ? { handoverNoteForNext: handoverNote } : {}),
        },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-visits'] });
      setOverrideVisit(null);
    },
  });

  const reviewAiMutation = useMutation({
    mutationFn: (vars: { visitId: string; decision: 'APPROVED' | 'EDITED_AND_APPROVED' | 'REJECTED'; publishToFamily: boolean }) =>
      adminFetch(`/visits/${vars.visitId}/ai-summary/review`, {
        method: 'POST',
        body: {
          decision: vars.decision,
          editedText: vars.decision === 'EDITED_AND_APPROVED' ? editedText : undefined,
          reviewNotes: reviewNotes || undefined,
          publishToFamily: vars.publishToFamily,
        },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-ai-queue'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
      setReviewItem(null);
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Live Visit Monitor & AI Summary Review</h1>
          <p className="text-sm text-slate-500">
            Track geofenced visit execution, apply Ops overrides, and human-review Gemini family updates.
          </p>
        </div>

        <div role="tablist" aria-label="Visits and AI Review Tabs" className="flex rounded-lg border border-slate-200 bg-white p-1">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'VISITS'}
            onClick={() => setTab('VISITS')}
            className={`rounded-md px-3.5 py-1.5 text-sm font-medium ${
              tab === 'VISITS' ? 'bg-brand-700 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Live Visit Monitor
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'AI_QUEUE'}
            onClick={() => setTab('AI_QUEUE')}
            className={`rounded-md px-3.5 py-1.5 text-sm font-medium ${
              tab === 'AI_QUEUE' ? 'bg-brand-700 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            AI Summary Queue ({aiQueue?.length ?? 0})
          </button>
        </div>
      </div>

      {tab === 'VISITS' ? (
        <div tabIndex={0} role="region" aria-labelledby="visits-monitor-caption" className="table-wrapper">
          <table className="cb-table">
            <caption id="visits-monitor-caption" className="visually-hidden">
              Live Pune visits monitor
            </caption>
            <thead>
              <tr>
                <th scope="col">Booking</th>
                <th scope="col">Elder & Locality</th>
                <th scope="col">Associate</th>
                <th scope="col">Check-In / Out (IST)</th>
                <th scope="col">Status</th>
                <th scope="col">Ops</th>
              </tr>
            </thead>
            <tbody>
              {(visitsData?.items ?? []).map((v) => (
                <tr key={v.id}>
                  <th scope="row" className="font-mono text-xs">{v.booking.bookingNumber}</th>
                  <td data-label="Elder & Locality">
                    <p className="font-semibold text-slate-900">{v.familyMember.fullName}</p>
                    <p className="text-xs text-slate-500">{v.booking.address.locality}</p>
                  </td>
                  <td data-label="Associate" className="text-xs">{v.associate?.user.fullName ?? 'Unassigned'}</td>
                  <td data-label="Check-In / Out" className="text-xs text-slate-600">
                    <p>In: {formatIstDateTime(v.checkedInAt)}</p>
                    <p>Out: {formatIstDateTime(v.checkedOutAt)}</p>
                  </td>
                  <td data-label="Status"><StatusBadge status={v.status} /></td>
                  <td data-label="Ops">
                    {v.status !== 'COMPLETED' && v.status !== 'CANCELLED' && (
                      <button
                        type="button"
                        onClick={() => {
                          setOverrideVisit(v);
                          setOverrideEventType(v.status === 'IN_PROGRESS' ? 'CHECK_OUT' : 'CHECK_IN');
                          setOverrideReason('');
                          setHandoverNote('');
                        }}
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Geofence Override
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {(aiQueue ?? []).length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 md:col-span-2">
              All AI-generated visit summaries have been reviewed.
            </div>
          ) : (
            (aiQueue ?? []).map((item) => (
              <article key={item.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-semibold text-slate-900">{item.visit.familyMember.fullName}</h2>
                    <p className="text-xs text-slate-500">
                      Associate: {item.visit.associate?.user.fullName ?? '—'} ·{' '}
                      {item.visit.scheduledDate.slice(0, 10)}
                    </p>
                  </div>
                  <StatusBadge status="PENDING_REVIEW" />
                </div>
                <p className="mt-3 text-sm text-slate-700">{item.summaryText}</p>
                <p className="mt-3 rounded bg-amber-50 px-2.5 py-1.5 text-[11px] font-medium text-amber-800">
                  {item.disclaimerLabel}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setReviewItem(item);
                    setEditedText(item.summaryText);
                    setReviewNotes('');
                  }}
                  className="mt-4 rounded-lg bg-brand-700 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-800"
                >
                  Review & Publish to Family
                </button>
              </article>
            ))
          )}
        </div>
      )}

      <ModalDialog
        open={Boolean(overrideVisit)}
        onClose={() => setOverrideVisit(null)}
        title={`Admin Geofence Override — ${overrideVisit?.booking.bookingNumber ?? ''}`}
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            overrideMutation.mutate();
          }}
        >
          <p className="text-xs text-slate-600">
            All geofence overrides are permanently logged to the immutable AuditLog.
          </p>
          <div>
            <label htmlFor="ovr-type" className="block text-xs font-medium text-slate-700">Event Type</label>
            <select
              id="ovr-type"
              value={overrideEventType}
              onChange={(e) => setOverrideEventType(e.target.value as 'CHECK_IN' | 'CHECK_OUT')}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="CHECK_IN">CHECK_IN</option>
              <option value="CHECK_OUT">CHECK_OUT</option>
            </select>
          </div>
          <div>
            <label htmlFor="ovr-reason" className="block text-xs font-medium text-slate-700">Override Reason</label>
            <input
              id="ovr-reason"
              required
              minLength={5}
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="GPS signal blocked inside basement parking; verified with elder by phone"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          {overrideEventType === 'CHECK_OUT' && (
            <div>
              <label htmlFor="ovr-handover" className="block text-xs font-medium text-slate-700">Handover Note</label>
              <textarea
                id="ovr-handover"
                required
                minLength={10}
                rows={3}
                value={handoverNote}
                onChange={(e) => setHandoverNote(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          )}
          <button
            type="submit"
            disabled={overrideMutation.isPending}
            className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white"
          >
            Confirm Override
          </button>
        </form>
      </ModalDialog>

      <ModalDialog
        open={Boolean(reviewItem)}
        onClose={() => setReviewItem(null)}
        title={`Review AI Family Update — ${reviewItem?.visit.familyMember.fullName ?? ''}`}
      >
        {reviewItem && (
          <div className="space-y-4">
            <div>
              <label htmlFor="ai-edit-text" className="block text-xs font-medium text-slate-700">
                Summary Text for Family
              </label>
              <textarea
                id="ai-edit-text"
                rows={5}
                value={editedText}
                onChange={(e) => setEditedText(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="ai-rev-notes" className="block text-xs font-medium text-slate-700">
                Internal Review Notes
              </label>
              <input
                id="ai-rev-notes"
                value={reviewNotes}
                onChange={(e) => setReviewNotes(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  reviewAiMutation.mutate({
                    visitId: reviewItem.visitId,
                    decision:
                      editedText.trim() !== reviewItem.summaryText.trim()
                        ? 'EDITED_AND_APPROVED'
                        : 'APPROVED',
                    publishToFamily: true,
                  })
                }
                className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                Approve & Publish to Family
              </button>
              <button
                type="button"
                onClick={() =>
                  reviewAiMutation.mutate({
                    visitId: reviewItem.visitId,
                    decision: 'REJECTED',
                    publishToFamily: false,
                  })
                }
                className="rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800"
              >
                Reject Draft
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
