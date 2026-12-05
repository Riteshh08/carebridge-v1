import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ModalDialog } from '../components/ModalDialog';
import { StatusBadge } from '../components/StatusBadge';
import { adminFetch, formatInr } from '../lib/api';

interface FamilyMemberRow {
  id: string;
  fullName: string;
  age: number;
  mobilityLevel: string;
  localEmergencyContactName: string;
  localEmergencyContactPhone: string;
  medicalConditionsSummary?: string | null;
  allergies?: string[];
  preferredAssociate?: { user: { fullName: string } } | null;
  addresses: Array<{ id: string; locality: string; addressLine1: string; pincode: string }>;
}

interface CareServiceRow {
  id: string;
  code: string;
  name: string;
  description: string;
  carePackType: string;
  visitsIncluded: number;
  durationMinutes: number;
  basePrice: string;
  taxRatePercent: string;
  sacCode: string;
  isActive: boolean;
}

export function FamiliesAndServicesPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'FAMILIES' | 'SERVICES'>('FAMILIES');
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [planModalMember, setPlanModalMember] = useState<FamilyMemberRow | null>(null);

  const [svcForm, setSvcForm] = useState({
    code: '',
    name: '',
    description: '',
    carePackType: 'SINGLE_VISIT',
    visitsIncluded: 1,
    durationMinutes: 120,
    basePrice: 999,
    taxRatePercent: 18,
    sacCode: '999319',
  });

  const [planForm, setPlanForm] = useState({
    careServiceId: '',
    title: '',
    goalsSummary: '',
    startDate: '2026-12-05',
    taskTitle: 'Measure resting BP, Pulse & SpO2',
  });

  useEffect(() => {
    document.title = 'Families & Services | CareBridge Ops';
  }, []);

  const { data: familiesData } = useQuery({
    queryKey: ['admin-families'],
    queryFn: () => adminFetch<{ items: FamilyMemberRow[] }>('/family-members', { query: { limit: 50 } }),
  });

  const { data: servicesData } = useQuery({
    queryKey: ['admin-services'],
    queryFn: () =>
      adminFetch<CareServiceRow[]>('/services', { query: { includeInactive: 'true' } }),
  });

  const createServiceMutation = useMutation({
    mutationFn: () => adminFetch('/services', { method: 'POST', body: svcForm }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-services'] });
      setServiceModalOpen(false);
    },
  });

  const createPlanMutation = useMutation({
    mutationFn: () =>
      adminFetch('/care-plans', {
        method: 'POST',
        body: {
          familyMemberId: planModalMember!.id,
          careServiceId: planForm.careServiceId || servicesData?.[0]?.id,
          title: planForm.title,
          goalsSummary: planForm.goalsSummary,
          startDate: planForm.startDate,
          tasks: [{ title: planForm.taskTitle, category: 'VITALS', isMandatory: true, sortOrder: 1 }],
        },
      }),
    onSuccess: () => {
      setPlanModalMember(null);
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Families, Care Plans & Services</h1>
          <p className="text-sm text-slate-500">
            Manage Pune elderly member profiles, care plans, and service pack catalogue.
          </p>
        </div>

        <div role="tablist" aria-label="Families and Services Tabs" className="flex rounded-lg border border-slate-200 bg-white p-1">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'FAMILIES'}
            onClick={() => setTab('FAMILIES')}
            className={`rounded-md px-3.5 py-1.5 text-sm font-medium ${
              tab === 'FAMILIES' ? 'bg-brand-700 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Elderly Profiles & Care Plans
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'SERVICES'}
            onClick={() => setTab('SERVICES')}
            className={`rounded-md px-3.5 py-1.5 text-sm font-medium ${
              tab === 'SERVICES' ? 'bg-brand-700 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Care Services Catalogue
          </button>
        </div>
      </div>

      {tab === 'FAMILIES' ? (
        <div tabIndex={0} role="region" aria-labelledby="families-caption" className="table-wrapper">
          <table className="cb-table">
            <caption id="families-caption" className="visually-hidden">
              Registered elderly family members in Pune
            </caption>
            <thead>
              <tr>
                <th scope="col">Elder</th>
                <th scope="col">Pune Address</th>
                <th scope="col">Local Emergency Contact</th>
                <th scope="col">Preferred Associate</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {(familiesData?.items ?? []).map((fm) => (
                <tr key={fm.id}>
                  <th scope="row">
                    <p className="font-semibold text-slate-900">
                      {fm.fullName} ({fm.age}y)
                    </p>
                    <p className="text-xs font-normal text-slate-500">{fm.mobilityLevel}</p>
                  </th>
                  <td data-label="Pune Address" className="text-xs text-slate-700">
                    {fm.addresses[0]
                      ? `${fm.addresses[0].addressLine1}, ${fm.addresses[0].locality} (${fm.addresses[0].pincode})`
                      : 'No address'}
                  </td>
                  <td data-label="Local Emergency" className="text-xs">
                    <p className="font-medium">{fm.localEmergencyContactName}</p>
                    <p className="text-slate-500">{fm.localEmergencyContactPhone}</p>
                  </td>
                  <td data-label="Preferred Associate" className="text-xs font-medium text-brand-700">
                    {fm.preferredAssociate?.user.fullName ?? 'None set'}
                  </td>
                  <td data-label="Actions">
                    <button
                      type="button"
                      onClick={() => {
                        setPlanModalMember(fm);
                        setPlanForm((p) => ({
                          ...p,
                          careServiceId: servicesData?.[0]?.id ?? '',
                          title: `${fm.fullName} Wellness Care Plan`,
                        }));
                      }}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Create Care Plan
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setServiceModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Care Service
            </button>
          </div>
          <div tabIndex={0} role="region" aria-labelledby="services-caption" className="table-wrapper">
            <table className="cb-table">
              <caption id="services-caption" className="visually-hidden">
                CareBridge care services and monthly packs catalogue
              </caption>
              <thead>
                <tr>
                  <th scope="col">Service</th>
                  <th scope="col">Pack Type</th>
                  <th scope="col">Duration</th>
                  <th scope="col">Base Price (INR)</th>
                  <th scope="col">GST / SAC</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {(servicesData ?? []).map((s) => (
                  <tr key={s.id}>
                    <th scope="row">
                      <p className="font-semibold text-slate-900">{s.name}</p>
                      <p className="font-mono text-[11px] font-normal text-slate-500">{s.code}</p>
                    </th>
                    <td data-label="Pack Type" className="text-xs">
                      {s.carePackType} ({s.visitsIncluded} visit{s.visitsIncluded > 1 ? 's' : ''})
                    </td>
                    <td data-label="Duration" className="text-xs">
                      {s.durationMinutes} mins
                    </td>
                    <td data-label="Base Price" className="font-semibold">
                      {formatInr(s.basePrice)}
                    </td>
                    <td data-label="GST / SAC" className="text-xs">
                      {s.taxRatePercent}% · SAC {s.sacCode}
                    </td>
                    <td data-label="Status">
                      <StatusBadge status={s.isActive ? 'ACTIVE' : 'SUSPENDED'} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ModalDialog
        open={serviceModalOpen}
        onClose={() => setServiceModalOpen(false)}
        title="Add Care Service"
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            createServiceMutation.mutate();
          }}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="svc-code" className="block text-xs font-medium text-slate-700">Code</label>
              <input
                id="svc-code"
                required
                value={svcForm.code}
                onChange={(e) => setSvcForm({ ...svcForm, code: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="MONTHLY_2_VISIT_PACK"
              />
            </div>
            <div>
              <label htmlFor="svc-name" className="block text-xs font-medium text-slate-700">Name</label>
              <input
                id="svc-name"
                required
                value={svcForm.name}
                onChange={(e) => setSvcForm({ ...svcForm, name: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label htmlFor="svc-desc" className="block text-xs font-medium text-slate-700">Description</label>
            <textarea
              id="svc-desc"
              required
              rows={2}
              value={svcForm.description}
              onChange={(e) => setSvcForm({ ...svcForm, description: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="svc-pack" className="block text-xs font-medium text-slate-700">Pack Type</label>
              <select
                id="svc-pack"
                value={svcForm.carePackType}
                onChange={(e) => setSvcForm({ ...svcForm, carePackType: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="SINGLE_VISIT">SINGLE_VISIT</option>
                <option value="MONTHLY_2_VISITS">MONTHLY_2_VISITS</option>
                <option value="MONTHLY_3_VISITS">MONTHLY_3_VISITS</option>
              </select>
            </div>
            <div>
              <label htmlFor="svc-visits" className="block text-xs font-medium text-slate-700">Visits</label>
              <input
                id="svc-visits"
                type="number"
                min={1}
                max={3}
                value={svcForm.visitsIncluded}
                onChange={(e) => setSvcForm({ ...svcForm, visitsIncluded: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="svc-price" className="block text-xs font-medium text-slate-700">Price (INR)</label>
              <input
                id="svc-price"
                type="number"
                min={100}
                value={svcForm.basePrice}
                onChange={(e) => setSvcForm({ ...svcForm, basePrice: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={createServiceMutation.isPending}
            className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800"
          >
            Save Service
          </button>
        </form>
      </ModalDialog>

      <ModalDialog
        open={Boolean(planModalMember)}
        onClose={() => setPlanModalMember(null)}
        title={`Create Care Plan for ${planModalMember?.fullName ?? ''}`}
      >
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            createPlanMutation.mutate();
          }}
        >
          <div>
            <label htmlFor="cp-title" className="block text-xs font-medium text-slate-700">Plan Title</label>
            <input
              id="cp-title"
              required
              value={planForm.title}
              onChange={(e) => setPlanForm({ ...planForm, title: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label htmlFor="cp-svc" className="block text-xs font-medium text-slate-700">Care Service</label>
            <select
              id="cp-svc"
              value={planForm.careServiceId}
              onChange={(e) => setPlanForm({ ...planForm, careServiceId: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {(servicesData ?? []).map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="cp-task" className="block text-xs font-medium text-slate-700">Mandatory Care Task</label>
            <input
              id="cp-task"
              required
              value={planForm.taskTitle}
              onChange={(e) => setPlanForm({ ...planForm, taskTitle: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={createPlanMutation.isPending}
            className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-800"
          >
            Create Care Plan
          </button>
        </form>
      </ModalDialog>
    </div>
  );
}
