import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { Navbar } from '@/components/layout/Navbar';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';

interface AuthLayoutProps {
  title: string;
  /** The link to the other form, for example "No account yet? Sign up". */
  alternative: { text: string; label: string; to: string };
  children: ReactNode;
}

export function AuthLayout({ title, alternative, children }: AuthLayoutProps) {
  const location = useLocation();

  return (
    <>
      <Navbar />
      <main id="main" tabIndex={-1} className="mx-auto max-w-md px-4 py-10 outline-none md:py-16">
        <Card>
          <CardHeader>
            <CardTitle>
              <h1 className="text-2xl font-bold">{title}</h1>
            </CardTitle>
          </CardHeader>
          <CardContent>{children}</CardContent>
          <CardFooter className="gap-1 text-muted-foreground">
            {alternative.text}
            {/* Passes the state on, so the page the user first wanted isn't lost. */}
            <Link
              to={alternative.to}
              state={location.state}
              className="font-medium text-primary underline underline-offset-4"
            >
              {alternative.label}
            </Link>
          </CardFooter>
        </Card>
      </main>
    </>
  );
}
