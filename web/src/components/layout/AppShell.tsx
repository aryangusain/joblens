import { useEffect } from 'react';
import { Outlet, useLocation, useNavigationType } from 'react-router';
import { AccountControls } from '@/features/auth/AccountControls';
import { Navbar } from './Navbar';

const appLinks = [
  { to: '/applications', label: 'Applications' },
  { to: '/settings', label: 'Settings' },
];

// Wraps every page of the app itself; the matched page renders in <Outlet>.
export function AppShell() {
  useScrollToTop();

  return (
    <>
      <Navbar
        links={appLinks}
        actions={
          <div className="hidden items-center gap-4 md:flex">
            <AccountControls />
          </div>
        }
        menuFooter={<AccountControls />}
      />
      <main id="main" tabIndex={-1} className="mx-auto max-w-5xl py-6 outline-none">
        <Outlet />
      </main>
    </>
  );
}

// Without this, a new page opens as far down as the last one was scrolled.
function useScrollToTop() {
  const { pathname } = useLocation();
  const navigationType = useNavigationType();

  useEffect(() => {
    // POP is Back, Forward or a reload, where the browser restores the position.
    if (navigationType !== 'POP') {
      window.scrollTo(0, 0);
    }
  }, [pathname, navigationType]);
}
