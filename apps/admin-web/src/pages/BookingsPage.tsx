import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ModalDialog } from '../components/ModalDialog';
import { StatusBadge } from '../components/StatusBadge';
import { adminFetch, formatInr } from '../lib/api';

interface BookingRow {
  id: string;
  bookingNumber: string;
  carePackType: string;
  packCycleMonth?: string | null;
  status: string;
  scheduledDate: string;
  slotWindow: string;
  totalAmount: string;
  version: number;
  familyMember: { id: string; fullName: string; preferredAssociateId?: string | null };
  address: { locality: string; pincode: string };
  careService: { name: string };
  assignments: Array<{
    isPreferredMatch: boolean;
    associate: { user: { fullName: string } };
  }>;
}

interface AssociateMatch {
  associateId: string;
  fullName: string;
  phone: string;
  isAvailableForWork: boolean;
  isPreferredAssociate: boolean;
  areaMatch: boolean;
  hasSlotConflict: boolean;
  ratingAverage: string;
  completedVisitsCount: number;
  preferredAreas: string[];
}

export function BookingsPage() {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [packFilter, setPackFilter] = useState('');
  const [selectedBooking, setSelectedBooking] = useState<BookingRow | null>(null);
  const [assignmentNote, setAssignmentNote] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Bookings & Matcher | CareBridge Ops';
  }, []);

  const { data: bookingsData, isLoading } = useQuery({
    queryKey: ['admin-bookings', statusFilter, packFilter],
    queryFn: () =>
      adminFetch<{ items: BookingRow[] }>('/bookings', {
        query: {
          status: statusFilter || undefined,
          carePackType: packFilter || undefined,
          limit: 50,
        },
      }),
  });

  const { data: matches } = useQuery({
    queryKey: ['booking-matcher', selectedBooking?.id],
    enabled: Boolean(selectedBooking),
    queryFn: () =>
      adminFetch<AssociateMatch[]>(`/admin/bookings/${selectedBooking!.id}/matching-associates`),
  });

  const assignMutation = useMutation({
    mutationFn: (vars: { bookingId: string; associateId: string; expectedVersion: number }) =>
      adminFetch(`/admin/bookings/${vars.bookingId}/assign`, {
        method: 'POST',
        body: {
          associateId: vars.associateId,
          expectedVersion: vars.expectedVersion,
          assignmentNote: assignmentNote || undefined,
        },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-bookings'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
      setSelectedBooking(null);
      setErrorMsg(null);
    },
    onError: (err) => {
      setErrorMsg(err instanceof Error ? err.message : 'Assignment failed');
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Bookings & Smart Associate Matcher</h1>
          <p className="text-sm text-slate-500">
            Continuity-first dispatch prioritizing each elder&apos;s Preferred Associate with transaction locks.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <div>
            <label htmlFor="bk-status" className="block text-xs font-medium text-slate-600">Status</label>
            <select
              id="bk-status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">All Statuses</option>
              <option value="PENDING_PAYMENT">PENDING PAYMENT</option>
              <option value="PENDING_REVIEW">PENDING REVIEW</option>
              <option value="ASSIGNED">ASSIGNED</option>
              <option value="CONFIRMED">CONFIRMED</option>
              <option value="IN_PROGRESS">IN PROGRESS</option>
              <option value="COMPLETED">COMPLETED</option>
              <option value="REJECTED_BY_ASSOCIATE">REJECTED BY ASSOCIATE</option>
            </select>
          </div>

          <div>
            <label htmlFor="bk-pack" className="block text-xs font-medium text-slate-600">Care Pack</label>
            <select
              id="bk-pack"
              value={packFilter}
              onChange={(e) => setPackFilter(e.target.value)}
              className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">All Packs</option>
              <option value="SINGLE_VISIT">SINGLE VISIT</option>
              <option value="MONTHLY_2_VISITS">MONTHLY 2 VISITS</option>
              <option value="MONTHLY_3_VISITS">MONTHLY 3 VISITS</option>
            </select>
          </div>
        </div>
      </div>

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading bookings...</p>
      ) : (
        <div tabIndex={0} role="region" aria-labelledby="bookings-caption" className="table-wrapper">
          <table className="cb-table">
            <caption id="bookings-caption" className="visually-hidden">
              CareBridge bookings and assignment status table
            </caption>
            <thead>
              <tr>
                <th scope="col">Booking #</th>
                <th scope="col">Elder & Locality</th>
                <th scope="col">Service & Schedule</th>
                <th scope="col">Assigned Associate</th>
                <th scope="col">Total</th>
                <th scope="col">Status</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {(bookingsData?.items ?? []).map((b) => {
                const activeAssign = b.assignments[0];
                const canAssign =
                  b.status === 'PENDING_REVIEW' ||
                  b.status === 'REJECTED_BY_ASSOCIATE' ||
                  b.status === 'ASSIGNED';

                return (
                  <tr key={b.id}>
                    <th scope="row" className="font-mono text-xs text-slate-800">
                      {b.bookingNumber}
                      <span className="block text-[11px] font-normal text-slate-400">
                        v{b.version}
                      </span>
                    </th>
                    <td data-label="Elder & Locality">
                      <p className="font-semibold text-slate-900">{b.familyMember.fullName}</p>
                      <p className="text-xs text-slate-500">
                        {b.address.locality}, Pune ({b.address.pincode})
                      </p>
                    </td>
                    <td data-label="Service & Schedule" className="text-xs">
                      <p className="font-medium text-slate-800">{b.careService.name}</p>
                      <p className="text-slate-500">
                        {b.scheduledDate.slice(0, 10)} · {b.slotWindow.replaceAll('_', ' ')}
                      </p>
                    </td>
                    <td data-label="Assigned Associate" className="text-xs">
                      {activeAssign ? (
                        <div>
                          <p className="font-medium text-slate-900">
                            {activeAssign.associate.user.fullName}
                          </p>
                          {activeAssign.isPreferredMatch && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand-700">
                              <Star className="h-3 w-3 fill-brand-600" aria-hidden="true" />
                              Preferred Match
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-amber-700">Needs Assignment</span>
                      )}
                    </td>
                    <td data-label="Total" className="font-semibold">
                      {formatInr(b.totalAmount)}
                    </td>
                    <td data-label="Status">
                      <StatusBadge status={b.status} />
                    </td>
                    <td data-label="Action">
                      {canAssign && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedBooking(b);
                            setErrorMsg(null);
                            setAssignmentNote('');
                          }}
                          className="rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-800"
                        >
                          Match & Assign
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ModalDialog
        open={Boolean(selectedBooking)}
        onClose={() => setSelectedBooking(null)}
        title={`Smart Associate Matcher — ${selectedBooking?.bookingNumber ?? ''}`}
      >
        {selectedBooking && (
          <div className="space-y-4">
            <p className="text-sm text-slate-600">
              Elder: <strong>{selectedBooking.familyMember.fullName}</strong> ·{' '}
              {selectedBooking.address.locality} · {selectedBooking.scheduledDate.slice(0, 10)} (
              {selectedBooking.slotWindow.replaceAll('_', ' ')})
            </p>

            {errorMsg && (
              <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                {errorMsg}
              </div>
            )}

            <div>
              <label htmlFor="assign-note" className="block text-xs font-medium text-slate-700">
                Assignment Note for Associate (optional)
              </label>
              <input
                id="assign-note"
                value={assignmentNote}
                onChange={(e) => setAssignmentNote(e.target.value)}
                placeholder="Continuity match for monthly wellness pack"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="space-y-2">
              {(matches ?? []).map((m) => (
                <div
                  key={m.associateId}
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 ${
                    m.isPreferredAssociate
                      ? 'border-brand-600 bg-brand-50/40'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-slate-900">{m.fullName}</p>
                      {m.isPreferredAssociate && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-brand-700 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                          <Star className="h-3 w-3" aria-hidden="true" />
                          Preferred Associate
                        </span>
                      )}
                      {m.areaMatch && (
                        <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11px] font-medium text-sky-800">
                          Area Match
                        </span>
                      )}
                      {m.hasSlotConflict && (
                        <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                          Slot Conflict
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      Rating {m.ratingAverage} · {m.completedVisitsCount} visits · Areas:{' '}
                      {(m.preferredAreas ?? []).join(', ')}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={m.hasSlotConflict || !m.isAvailableForWork || assignMutation.isPending}
                    onClick={() =>
                      assignMutation.mutate({
                        bookingId: selectedBooking.id,
                        associateId: m.associateId,
                        expectedVersion: selectedBooking.version,
                      })
                    }
                    className="rounded-lg bg-brand-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-800 disabled:cursor-not-allowed disabled:bg-slate-300"
                  >
                    Assign
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
