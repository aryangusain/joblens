import type { ReactNode } from 'react';
import { Navbar } from '@/components/layout/Navbar';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface AuthLayoutProps {
  title: string;
  children: ReactNode;
}

export function AuthLayout({ title, children }: AuthLayoutProps) {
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
        </Card>
      </main>
    </>
  );
}
