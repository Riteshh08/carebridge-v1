import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AdminLayout } from './components/AdminLayout';
import { AuthProvider, useAuth } from './lib/auth-context';
import { AssociatesPage } from './pages/AssociatesPage';
import { BillingAndGovernancePage } from './pages/BillingAndGovernancePage';
import { BookingsPage } from './pages/BookingsPage';
import { FamiliesAndServicesPage } from './pages/FamiliesAndServicesPage';
import { LoginPage } from './pages/LoginPage';
import { OverviewPage } from './pages/OverviewPage';
import { SosCommandPage } from './pages/SosCommandPage';
import { VisitsAndAiReviewPage } from './pages/VisitsAndAiReviewPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      retry: 1,
    },
  },
});

function RequireAdmin({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();
  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-sm text-slate-600">
        Verifying CareBridge Ops session...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              element={
                <RequireAdmin>
                  <AdminLayout />
                </RequireAdmin>
              }
            >
              <Route path="/" element={<OverviewPage />} />
              <Route path="/bookings" element={<BookingsPage />} />
              <Route path="/visits" element={<VisitsAndAiReviewPage />} />
              <Route path="/associates" element={<AssociatesPage />} />
              <Route path="/families" element={<FamiliesAndServicesPage />} />
              <Route path="/sos" element={<SosCommandPage />} />
              <Route path="/billing" element={<BillingAndGovernancePage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
