import { BriefcaseBusiness, Menu } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router';
import { Button } from '@/components/ui/button';
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
} from '@/components/ui/navigation-menu';
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';

interface NavbarLink {
  to: string;
  label: string;
}

interface NavbarProps {
  links?: NavbarLink[];
  /** Buttons on the right, for example "Log in". */
  actions?: ReactNode;
  /** Shown below the links in the mobile menu. */
  menuFooter?: ReactNode;
}

// NavLink sets aria-current="page" on the active link. The underline means
// colour isn't the only sign of which page is open.
const activeLinkClasses =
  'aria-[current=page]:font-semibold aria-[current=page]:text-primary aria-[current=page]:underline aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-8';

export function Navbar({ links = [], actions, menuFooter }: NavbarProps) {
  return (
    <header className="border-b bg-card">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground"
      >
        Skip to content
      </a>
      <div className="mx-auto flex h-16 max-w-5xl items-center gap-6 px-4">
        <Link to="/" className="flex items-center gap-2 text-lg font-bold">
          <BriefcaseBusiness className="size-5 text-primary" aria-hidden="true" />
          JobLens
        </Link>
        {links.length > 0 && <DesktopLinks links={links} />}
        <div className="ml-auto flex items-center gap-2">
          {actions}
          {links.length > 0 && <MobileMenu links={links} footer={menuFooter} />}
        </div>
      </div>
    </header>
  );
}

function DesktopLinks({ links }: { links: NavbarLink[] }) {
  return (
    <NavigationMenu viewport={false} className="hidden md:flex">
      <NavigationMenuList className="gap-1">
        {links.map((link) => (
          <NavigationMenuItem key={link.to}>
            <NavigationMenuLink asChild className={activeLinkClasses}>
              <NavLink to={link.to}>{link.label}</NavLink>
            </NavigationMenuLink>
          </NavigationMenuItem>
        ))}
      </NavigationMenuList>
    </NavigationMenu>
  );
}

// By default Radix focuses the first button and skips links. That would be
// "Log out", so pressing Enter twice on the menu button would sign the user out.
function focusMenuItself(event: Event) {
  event.preventDefault();
  (event.currentTarget as HTMLElement).focus();
}

function MobileMenu({ links, footer }: { links: NavbarLink[]; footer?: ReactNode }) {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon-lg" className="md:hidden" aria-label="Open menu">
          <Menu />
        </Button>
      </SheetTrigger>
      <SheetContent onOpenAutoFocus={focusMenuItself}>
        <SheetHeader>
          <SheetTitle>Menu</SheetTitle>
          <SheetDescription className="sr-only">Links to the main pages</SheetDescription>
        </SheetHeader>
        <nav aria-label="Main" className="flex flex-col gap-1 px-2">
          {links.map((link) => (
            // SheetClose closes the menu when a link is followed.
            <SheetClose asChild key={link.to}>
              <NavLink
                to={link.to}
                className={`rounded-lg p-3 text-base hover:bg-muted ${activeLinkClasses}`}
              >
                {link.label}
              </NavLink>
            </SheetClose>
          ))}
        </nav>
        {footer && <SheetFooter>{footer}</SheetFooter>}
      </SheetContent>
    </Sheet>
  );
}
