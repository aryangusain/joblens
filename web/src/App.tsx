import { Route, Routes } from 'react-router';
import { AppShell } from '@/components/layout/AppShell';
import { ApplicationDetailPage } from '@/features/applications/ApplicationDetailPage';
import { ApplicationsPage } from '@/features/applications/ApplicationsPage';
import { EditApplicationPage } from '@/features/applications/EditApplicationPage';
import { NewApplicationPage } from '@/features/applications/NewApplicationPage';
import { GuestRoute } from '@/features/auth/GuestRoute';
import { LoginPage } from '@/features/auth/LoginPage';
import { ProtectedRoute } from '@/features/auth/ProtectedRoute';
import { SignupPage } from '@/features/auth/SignupPage';
import { LandingPage } from '@/features/landing/LandingPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { PlaceholderPage } from '@/pages/PlaceholderPage';

// The router itself is in main.tsx, so tests can use an in-memory one.
export function App() {
  return (
    <Routes>
      <Route element={<GuestRoute />}>
        <Route index element={<LandingPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="signup" element={<SignupPage />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route path="applications" element={<ApplicationsPage />} />
          <Route path="applications/new" element={<NewApplicationPage />} />
          <Route path="applications/:id" element={<ApplicationDetailPage />} />
          <Route path="applications/:id/edit" element={<EditApplicationPage />} />
          <Route path="settings" element={<PlaceholderPage title="Settings" />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
