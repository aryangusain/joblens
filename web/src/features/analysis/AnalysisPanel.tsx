import { useState } from 'react';
import { QueryState } from '@/components/QueryState';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { AnalysisForm } from './AnalysisForm';
import { AnalysisResultCard } from './AnalysisResultCard';
import { useAnalysis } from './useAnalysis';

export function AnalysisPanel({ applicationId }: { applicationId: string }) {
  const query = useAnalysis(applicationId);
  const [isRerunning, setIsRerunning] = useState(false);

  return (
    <QueryState
      query={query}
      loadingLabel="Loading analysis"
      skeleton={<Skeleton className="h-48 w-full" />}
      errorTitle="Couldn't load the analysis"
      headingLevel="h3"
    >
      {(analysis) => {
        if (!analysis) {
          return <AnalysisForm applicationId={applicationId} />;
        }

        if (analysis.status === 'PENDING' && !analysis.timedOut) {
          return (
            <div role="status" className="flex items-center gap-3 rounded-lg border bg-card p-4">
              <Spinner aria-hidden="true" />
              Analysing the job description. This can take up to a minute.
            </div>
          );
        }

        const form = (
          <AnalysisForm
            applicationId={applicationId}
            jobDescription={analysis.jobDescription}
            onRequested={() => setIsRerunning(false)}
          />
        );

        if (analysis.status === 'COMPLETED') {
          return (
            <>
              <AnalysisResultCard result={analysis.result} />
              {isRerunning ? (
                form
              ) : (
                <Button
                  variant="outline"
                  size="lg"
                  className="w-fit"
                  onClick={() => setIsRerunning(true)}
                >
                  Analyse again
                </Button>
              )}
            </>
          );
        }

        return (
          <>
            <p role="alert" className="text-destructive">
              {problemMessage(analysis.failureReason)}
            </p>
            {form}
          </>
        );
      }}
    </QueryState>
  );
}

/** failureReason is null when the analysis timed out. */
function problemMessage(failureReason: string | null): string {
  switch (failureReason) {
    case null:
      return 'The analysis is taking too long. Please run it again.';
    case 'INVALID_OUTPUT':
      return "The AI's answer couldn't be used. Check the job description and try again.";
    default:
      return "The analysis failed because the AI service didn't respond. Please try again.";
  }
}
