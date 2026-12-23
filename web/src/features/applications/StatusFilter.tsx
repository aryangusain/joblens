import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  applicationStatuses,
  isApplicationStatus,
  statusLabels,
  type ApplicationStatus,
} from './applicationStatus';

// Radix doesn't allow an item with an empty value.
const ALL = 'ALL';

interface StatusFilterProps {
  value: ApplicationStatus | undefined;
  onChange: (status: ApplicationStatus | undefined) => void;
}

export function StatusFilter({ value, onChange }: StatusFilterProps) {
  return (
    <Select
      value={value ?? ALL}
      onValueChange={(selected) => onChange(isApplicationStatus(selected) ? selected : undefined)}
    >
      <SelectTrigger
        aria-label="Filter by status"
        className="w-full bg-card data-[size=default]:h-10 sm:w-44"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper">
        <SelectGroup>
          <SelectItem value={ALL}>All statuses</SelectItem>
          {applicationStatuses.map((status) => (
            <SelectItem key={status} value={status}>
              {statusLabels[status]}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
