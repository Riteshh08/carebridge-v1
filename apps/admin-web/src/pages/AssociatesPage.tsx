import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FileCheck2, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ModalDialog } from '../components/ModalDialog';
import { StatusBadge } from '../components/StatusBadge';
import { adminFetch, formatIstDateTime } from '../lib/api';

interface AssociateDoc {
  id: string;
  docType: string;
  storageKey: string;
  mimeType: string;
  status: string;
  rejectionReason?: string | null;
  uploadedAt: string;
}

interface AssociateRow {
  id: string;
  verificationStatus: string;
  isAvailableForWork: boolean;
  preferredAreas: string[];
  languagesSpoken: string[];
  yearsExperience: number;
  policeVerificationRef?: string | null;
  completedVisitsCount: number;
  user: { id: string; fullName: string; email: string; phone: string; city: string };
  documents: AssociateDoc[];
  availabilities: Array<{ dayOfWeek: number | null; startTime: string; endTime: string; isAvailable: boolean }>;
}

export function AssociatesPage() {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [areaFilter, setAreaFilter] = useState<string>('');
  const [selectedAssociate, setSelectedAssociate] = useState<AssociateRow | null>(null);
  const [policeRef, setPoliceRef] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Associates & KYC | CareBridge Ops';
  }, []);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-associates', statusFilter, areaFilter],
    queryFn: () =>
      adminFetch<{ items: AssociateRow[] }>('/admin/associates', {
        query: {
          verificationStatus: statusFilter || undefined,
          area: areaFilter || undefined,
          limit: 50,
        },
      }),
  });

  const docReviewMutation = useMutation({
    mutationFn: (vars: { associateId: string; docId: string; status: 'VERIFIED' | 'REJECTED'; rejectionReason?: string }) =>
      adminFetch(`/admin/associates/${vars.associateId}/documents/${vars.docId}`, {
        method: 'PATCH',
        body: { status: vars.status, rejectionReason: vars.rejectionReason },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-associates'] });
      setActionMsg('Document verification status updated.');
    },
  });

  const verifyAssociateMutation = useMutation({
    mutationFn: (vars: { associateId: string; verificationStatus: string }) =>
      adminFetch(`/admin/associates/${vars.associateId}/verification`, {
        method: 'PATCH',
        body: {
          verificationStatus: vars.verificationStatus,
          policeClearanceRef: policeRef || undefined,
          reviewNotes: reviewNotes || undefined,
        },
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-associates'] });
      void qc.invalidateQueries({ queryKey: ['admin-overview'] });
      setSelectedAssociate(null);
      setActionMsg('Associate verification status updated.');
    },
  });

  const openDocumentPreview = async (docId: string) => {
    setPreviewUrl(null);
    const res = await adminFetch<{ url: string }>('/storage/presign-download', {
      method: 'POST',
      body: { entityType: 'ASSOCIATE_DOCUMENT', recordId: docId },
    });
    setPreviewUrl(res.url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Associates & KYC Verification</h1>
          <p className="text-sm text-slate-500">
            Review Aadhaar, PAN, Police Clearance Certificates, and manage Pune service areas.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <div>
            <label htmlFor="assoc-status-filter" className="block text-xs font-medium text-slate-600">
              Verification Status
            </label>
            <select
              id="assoc-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">All Statuses</option>
              <option value="PENDING">PENDING</option>
              <option value="DOCUMENTS_SUBMITTED">DOCUMENTS SUBMITTED</option>
              <option value="UNDER_REVIEW">UNDER REVIEW</option>
              <option value="POLICE_VERIFIED">POLICE VERIFIED</option>
              <option value="APPROVED">APPROVED</option>
              <option value="REJECTED">REJECTED</option>
              <option value="SUSPENDED">SUSPENDED</option>
            </select>
          </div>
          <div>
            <label htmlFor="assoc-area-filter" className="block text-xs font-medium text-slate-600">
              Pune Area
            </label>
            <input
              id="assoc-area-filter"
              type="search"
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value)}
              placeholder="e.g. Kothrud"
              className="mt-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
        </div>
      </div>

      {actionMsg && (
        <p role="status" aria-live="polite" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-800">
          {actionMsg}
        </p>
      )}

      {isLoading ? (
        <p className="text-sm text-slate-500">Loading associates...</p>
      ) : (
        <div tabIndex={0} role="region" aria-labelledby="associates-table-caption" className="table-wrapper">
          <table className="cb-table">
            <caption id="associates-table-caption" className="visually-hidden">
              Pune care associates directory and verification queue
            </caption>
            <thead>
              <tr>
                <th scope="col">Associate</th>
                <th scope="col">Areas & Languages</th>
                <th scope="col">Verification</th>
                <th scope="col">Docs</th>
                <th scope="col">Available</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {(data?.items ?? []).map((a) => (
                <tr key={a.id}>
                  <th scope="row">
                    <p className="font-semibold text-slate-900">{a.user.fullName}</p>
                    <p className="text-xs font-normal text-slate-500">
                      {a.user.phone} · {a.yearsExperience} yrs exp
                    </p>
                  </th>
                  <td data-label="Areas & Languages" className="text-xs text-slate-700">
                    <p>{(a.preferredAreas ?? []).join(', ') || 'No areas set'}</p>
                    <p className="text-slate-500">{(a.languagesSpoken ?? []).join(', ')}</p>
                  </td>
                  <td data-label="Verification">
                    <StatusBadge status={a.verificationStatus} />
                    {a.policeVerificationRef && (
                      <p className="mt-1 font-mono text-[11px] text-slate-500">
                        PCC: {a.policeVerificationRef}
                      </p>
                    )}
                  </td>
                  <td data-label="Docs" className="text-xs">
                    {a.documents.length} uploaded
                  </td>
                  <td data-label="Available" className="text-xs">
                    {a.isAvailableForWork ? 'Active' : 'Off Duty'}
                  </td>
                  <td data-label="Actions">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAssociate(a);
                        setPoliceRef(a.policeVerificationRef ?? '');
                        setReviewNotes('');
                        setPreviewUrl(null);
                      }}
                      className="rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-800"
                    >
                      Review KYC
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ModalDialog
        open={Boolean(selectedAssociate)}
        onClose={() => setSelectedAssociate(null)}
        title={`Verify Associate: ${selectedAssociate?.user.fullName ?? ''}`}
      >
        {selectedAssociate && (
          <div className="space-y-5">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2 rounded-lg border border-slate-200 p-3">
                <h3 className="text-sm font-semibold text-slate-900">Submitted Documents</h3>
                {selectedAssociate.documents.length === 0 ? (
                  <p className="text-xs text-slate-500">No KYC documents uploaded yet.</p>
                ) : (
                  <ul className="space-y-2">
                    {selectedAssociate.documents.map((doc) => (
                      <li key={doc.id} className="rounded-md bg-slate-50 p-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold">{doc.docType}</span>
                          <StatusBadge status={doc.status} />
                        </div>
                        <p className="mt-1 text-slate-500">
                          {doc.mimeType} · {formatIstDateTime(doc.uploadedAt)}
                        </p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => void openDocumentPreview(doc.id)}
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium hover:bg-slate-100"
                          >
                            Presigned View
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              docReviewMutation.mutate({
                                associateId: selectedAssociate.id,
                                docId: doc.id,
                                status: 'VERIFIED',
                              })
                            }
                            className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <FileCheck2 className="h-3 w-3" aria-hidden="true" />
                            Verify
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              docReviewMutation.mutate({
                                associateId: selectedAssociate.id,
                                docId: doc.id,
                                status: 'REJECTED',
                                rejectionReason: 'Illegible scan',
                              })
                            }
                            className="inline-flex items-center gap-1 rounded bg-rose-600 px-2 py-1 text-xs font-semibold text-white hover:bg-rose-700"
                          >
                            <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                            Reject
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="space-y-3 rounded-lg border border-slate-200 p-3">
                <h3 className="text-sm font-semibold text-slate-900">Document Preview & Decision</h3>
                {previewUrl ? (
                  <div className="rounded bg-slate-100 p-3 text-xs">
                    <p className="font-medium text-slate-700">Short-lived Presigned URL Ready</p>
                    <a
                      href={previewUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-block font-semibold text-brand-700 underline"
                    >
                      Open Private S3 Object in New Tab
                    </a>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Click &ldquo;Presigned View&rdquo; on any document to inspect via a 10-minute S3 link.
                  </p>
                )}

                <div>
                  <label htmlFor="pcc-ref" className="block text-xs font-medium text-slate-700">
                    Police Clearance Reference
                  </label>
                  <input
                    id="pcc-ref"
                    type="text"
                    value={policeRef}
                    onChange={(e) => setPoliceRef(e.target.value)}
                    placeholder="e.g. PUNE-PCC-2026-08421"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="review-notes" className="block text-xs font-medium text-slate-700">
                    Ops Verification Notes
                  </label>
                  <textarea
                    id="review-notes"
                    rows={3}
                    value={reviewNotes}
                    onChange={(e) => setReviewNotes(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    disabled={verifyAssociateMutation.isPending}
                    onClick={() =>
                      verifyAssociateMutation.mutate({
                        associateId: selectedAssociate.id,
                        verificationStatus: 'APPROVED',
                      })
                    }
                    className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    Approve Associate
                  </button>
                  <button
                    type="button"
                    disabled={verifyAssociateMutation.isPending}
                    onClick={() =>
                      verifyAssociateMutation.mutate({
                        associateId: selectedAssociate.id,
                        verificationStatus: 'REJECTED',
                      })
                    }
                    className="rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800"
                  >
                    Reject
                  </button>
                  <button
                    type="button"
                    disabled={verifyAssociateMutation.isPending}
                    onClick={() =>
                      verifyAssociateMutation.mutate({
                        associateId: selectedAssociate.id,
                        verificationStatus: 'SUSPENDED',
                      })
                    }
                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Suspend
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
