const TONES: Record<string, string> = {
  APPROVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  VERIFIED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CAPTURED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  RESOLVED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',

  CONFIRMED: 'bg-teal-50 text-teal-700 border-teal-200',
  ASSIGNED: 'bg-sky-50 text-sky-700 border-sky-200',
  IN_PROGRESS: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  PENDING_REVIEW: 'bg-amber-50 text-amber-800 border-amber-200',
  DOCUMENTS_SUBMITTED: 'bg-amber-50 text-amber-800 border-amber-200',
  PENDING_PAYMENT: 'bg-slate-100 text-slate-700 border-slate-200',
  PENDING: 'bg-slate-100 text-slate-700 border-slate-200',
  SCHEDULED: 'bg-slate-100 text-slate-700 border-slate-200',

  TRIGGERED: 'bg-rose-50 text-rose-700 border-rose-200',
  OPS_ESCALATED: 'bg-rose-100 text-rose-800 border-rose-300',
  CRITICAL: 'bg-rose-100 text-rose-800 border-rose-300',
  REJECTED: 'bg-rose-50 text-rose-700 border-rose-200',
  REJECTED_BY_ASSOCIATE: 'bg-rose-50 text-rose-700 border-rose-200',
  CANCELLED_BY_CUSTOMER: 'bg-slate-100 text-slate-500 border-slate-200',
  CANCELLED_BY_ADMIN: 'bg-slate-100 text-slate-500 border-slate-200',
  SUSPENDED: 'bg-rose-50 text-rose-700 border-rose-200',
};

export function StatusBadge({ status }: { status: string }) {
  const tone = TONES[status] ?? 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${tone}`}
    >
      {status.replaceAll('_', ' ')}
    </span>
  );
}
