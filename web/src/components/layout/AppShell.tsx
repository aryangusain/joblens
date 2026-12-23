import { useEffect, useRef, type RefObject } from 'react';
import { Outlet, useLocation, useNavigationType } from 'react-router';
import { AccountControls } from '@/features/auth/AccountControls';
import { Navbar } from './Navbar';

const appLinks = [
  { to: '/applications', label: 'Applications' },
  { to: '/settings', label: 'Settings' },
];

// Wraps every page of the app itself; the matched page renders in <Outlet>.
export function AppShell() {
  const mainRef = useRef<HTMLElement>(null);
  useScrollToTop();
  useFocusOnNavigation(mainRef);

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
      <main
        ref={mainRef}
        id="main"
        tabIndex={-1}
        className="mx-auto max-w-5xl py-6 outline-none"
      >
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

// The link that was followed is gone, and focus would be lost with it. This starts
// the keyboard and screen readers at the new page's content instead. Only the path
// counts: filters change the query, and must not take focus from the search box.
function useFocusOnNavigation(mainRef: RefObject<HTMLElement | null>) {
  const { pathname } = useLocation();
  const focusedPath = useRef(pathname);

  useEffect(() => {
    if (focusedPath.current !== pathname) {
      focusedPath.current = pathname;
      // useScrollToTop and the browser decide the scroll position.
      mainRef.current?.focus({ preventScroll: true });
    }
  }, [pathname, mainRef]);
}
