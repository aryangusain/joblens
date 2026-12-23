import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';

// Disabled while submitting, so a double click can't send the form twice.
export function SubmitButton({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <Button type="submit" className="h-10" disabled={pending}>
      {pending && <Spinner />}
      {children}
    </Button>
  );
}
