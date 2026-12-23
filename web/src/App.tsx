import { Route, Routes } from 'react-router';
import { AppShell } from '@/components/layout/AppShell';
import { LandingPage } from '@/features/landing/LandingPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { PlaceholderPage } from '@/pages/PlaceholderPage';

// The router itself is in main.tsx, so tests can use an in-memory one.
export function App() {
  return (
    <Routes>
      <Route index element={<LandingPage />} />
      <Route path="login" element={<PlaceholderPage title="Log in" />} />
      <Route path="signup" element={<PlaceholderPage title="Sign up" />} />

      <Route element={<AppShell />}>
        <Route path="applications" element={<PlaceholderPage title="Applications" />} />
        <Route path="settings" element={<PlaceholderPage title="Settings" />} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
