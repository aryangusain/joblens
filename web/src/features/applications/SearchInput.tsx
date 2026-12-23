import { Search } from 'lucide-react';
import { useEffect, useEffectEvent, useState } from 'react';
import { Input } from '@/components/ui/input';
import { MAX_SEARCH_CHARACTERS } from './useApplicationFilters';

const DEBOUNCE_MS = 300;

interface SearchInputProps {
  /** The search currently in the URL. */
  value: string;
  onSearch: (text: string) => void;
}

// Holds the text while it is being typed, and passes it on after a short pause
// so that not every keystroke becomes a request.
export function SearchInput({ value, onSearch }: SearchInputProps) {
  const [text, setText] = useState(value);
  const [submitted, setSubmitted] = useState(value);
  const [previousValue, setPreviousValue] = useState(value);

  // The URL can also change without typing, through Back or "Clear filters", and
  // then the input follows it. When the change is our own search arriving, the
  // text is left alone, because the user may have typed more since.
  if (value !== previousValue) {
    setPreviousValue(value);
    if (value !== submitted) {
      setSubmitted(value);
      setText(value);
    }
  }

  const submit = useEffectEvent((search: string) => {
    setSubmitted(search);
    onSearch(search);
  });

  useEffect(() => {
    const search = text.trim();
    if (search === value) {
      return;
    }
    const timer = setTimeout(() => submit(search), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text, value]);

  return (
    <div className="relative flex-1">
      <Search
        className="pointer-events-none absolute top-3 left-3 size-4 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        type="search"
        aria-label="Search by company or role"
        placeholder="Search by company or role"
        className="h-10 bg-card pl-9"
        maxLength={MAX_SEARCH_CHARACTERS}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
    </div>
  );
}
