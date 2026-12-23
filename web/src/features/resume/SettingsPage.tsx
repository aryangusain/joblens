import { PageHeader } from '@/components/layout/PageHeader';
import { QueryState } from '@/components/QueryState';
import { Section } from '@/components/Section';
import { Skeleton } from '@/components/ui/skeleton';
import { usePageTitle } from '@/lib/usePageTitle';
import { ResumeForm } from './ResumeForm';
import { useResume } from './useResume';

export function SettingsPage() {
  usePageTitle('Settings');
  const query = useResume();

  return (
    <div className="flex flex-col gap-6 px-4">
      <PageHeader title="Settings" />
      <Section title="Resume">
        <p className="text-muted-foreground">
          Paste your resume as plain text. It is compared with a job description when you run an
          analysis.
        </p>
        <QueryState
          query={query}
          loadingLabel="Loading resume"
          skeleton={<Skeleton className="h-48 w-full max-w-2xl" />}
          errorTitle="Couldn't load your resume"
          headingLevel="h3"
        >
          {(resume) => <ResumeForm savedText={resume?.resumeText ?? ''} />}
        </QueryState>
      </Section>
    </div>
  );
}
