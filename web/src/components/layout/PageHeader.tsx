import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  /** Shown beside the title, for example a "New application" button. */
  action?: ReactNode;
}

export function PageHeader({ title, action }: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <h1 className="text-2xl font-bold">{title}</h1>
      {action}
    </div>
  );
}
