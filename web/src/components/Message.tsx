import type { ReactNode } from 'react';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@/components/ui/empty';

interface MessageProps {
  title: string;
  description: string;
  children: ReactNode;
}

// Fills the place of content that is empty, missing or failed to load.
export function Message({ title, description, children }: MessageProps) {
  return (
    <Empty className="border border-solid bg-card py-12">
      <EmptyHeader>
        <EmptyTitle className="text-lg">
          <h2>{title}</h2>
        </EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>{children}</EmptyContent>
    </Empty>
  );
}
