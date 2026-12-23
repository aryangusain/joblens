import { PageHeader } from '@/components/layout/PageHeader';

// Stands in for pages that later steps build. Delete it once none are left.
export function PlaceholderPage({ title }: { title: string }) {
  return (
    <div className="p-4">
      <PageHeader title={title} />
      <p className="mt-2 text-muted-foreground">This page isn&apos;t built yet.</p>
    </div>
  );
}
