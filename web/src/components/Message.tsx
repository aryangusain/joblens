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
  /** Use h3 inside a Section, whose own title is an h2. */
  headingLevel?: 'h2' | 'h3';
  children: ReactNode;
}

// Fills the place of content that is empty, missing or failed to load.
export function Message({
  title,
  description,
  headingLevel: Heading = 'h2',
  children,
}: MessageProps) {
  return (
    <Empty className="border border-solid bg-card py-12">
      <EmptyHeader>
        <EmptyTitle className="text-lg">
          <Heading>{title}</Heading>
        </EmptyTitle>
        <EmptyDescription>{description}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>{children}</EmptyContent>
    </Empty>
  );
}
