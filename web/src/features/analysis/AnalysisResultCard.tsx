import type { AnalysisResult } from './useAnalysis';

export function AnalysisResultCard({ result }: { result: AnalysisResult }) {
  return (
    <div className="flex flex-col gap-6 rounded-lg border bg-card p-4">
      <div className="flex flex-col gap-2">
        <h3 className="text-sm text-muted-foreground">Match score</h3>
        <p className="text-2xl font-bold">{result.matchScore} / 100</p>
        <p className="wrap-anywhere">{result.summary}</p>
      </div>
      <div className="grid gap-6 sm:grid-cols-2">
        <ResultList title="Matching skills" items={result.matchingSkills} />
        <ResultList title="Missing skills" items={result.missingSkills} />
      </div>
      <ResultList title="Suggestions" items={result.suggestions} />
    </div>
  );
}

function ResultList({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="font-semibold">{title}</h3>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">None found.</p>
      ) : (
        <ul className="flex list-disc flex-col gap-1 pl-5 text-sm">
          {items.map((item, index) => (
            // The LLM may repeat itself, so the text alone isn't a safe key. The
            // list never changes order, so the index is.
            <li key={index} className="wrap-anywhere">
              {item}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
