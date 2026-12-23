import { Outlet } from 'react-router';
import { Navbar } from './Navbar';

const appLinks = [
  { to: '/applications', label: 'Applications' },
  { to: '/settings', label: 'Settings' },
];

// Wraps every page of the app itself; the matched page renders in <Outlet>.
export function AppShell() {
  return (
    <>
      <Navbar links={appLinks} />
      <main id="main" tabIndex={-1} className="mx-auto max-w-5xl py-6 outline-none">
        <Outlet />
      </main>
    </>
  );
}
