import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  CreditCard,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { adminFetch } from '../lib/api';
import { useAuth } from '../lib/auth-context';

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/bookings', label: 'Bookings & Matcher', icon: CalendarClock },
  { to: '/visits', label: 'Visits & AI Review', icon: Activity },
  { to: '/associates', label: 'Associates & KYC', icon: ShieldCheck },
  { to: '/families', label: 'Families & Services', icon: Users },
  { to: '/sos', label: 'SOS Command', icon: AlertTriangle },
  { to: '/billing', label: 'Billing & Governance', icon: CreditCard },
];

export function AdminLayout() {
  const { user, logout } = useAuth();

  const { data: openSos } = useQuery({
    queryKey: ['sos-open-banner'],
    queryFn: () =>
      adminFetch<{ items: Array<{ id: string; reason: string; status: string }> }>('/sos', {
        query: { status: 'OPS_ESCALATED', limit: 5 },
      }),
    refetchInterval: 15_000,
  });

  const activeAlertsCount = openSos?.items.length ?? 0;

  return (
    <div className="min-h-screen bg-slate-50 lg:flex">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <aside className="border-b border-slate-200 bg-white lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-700 text-white">
              <HeartHandshake className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">CareBridge Ops</p>
              <p className="text-xs text-slate-500">Pune Operations (V1)</p>
            </div>
          </div>
        </div>

        <nav aria-label="Primary" className="p-3">
          <ul className="flex gap-1 overflow-x-auto lg:flex-col">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                        isActive
                          ? 'bg-brand-50 text-brand-800'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                    {item.to === '/sos' && activeAlertsCount > 0 && (
                      <span className="ml-auto rounded-full bg-rose-600 px-2 py-0.5 text-xs font-bold text-white">
                        {activeAlertsCount}
                      </span>
                    )}
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="hidden border-t border-slate-200 p-4 lg:block">
          <p className="truncate text-sm font-semibold text-slate-900">{user?.fullName}</p>
          <p className="truncate text-xs text-slate-500">{user?.email}</p>
          <button
            type="button"
            onClick={() => void logout()}
            className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign Out
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3 lg:hidden">
          <span className="text-sm font-semibold text-slate-700">{user?.fullName}</span>
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-700"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign Out
          </button>
        </header>

        {activeAlertsCount > 0 && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 bg-rose-600 px-6 py-3 text-sm font-medium text-white"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {activeAlertsCount} active escalated SOS alert(s) require immediate Ops review.
              </span>
            </div>
            <NavLink
              to="/sos"
              className="rounded-md bg-white px-3 py-1 text-xs font-bold text-rose-700 hover:bg-rose-50"
            >
              Open SOS Command
            </NavLink>
          </div>
        )}

        <main id="main-content" tabIndex={-1} className="flex-1 p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
