import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { applicationStatuses, isApplicationStatus, type ApplicationStatus } from './applicationStatus';
import { StatusBadge } from './StatusBadge';

interface StatusSelectProps {
  /** For the label's htmlFor. */
  id: string;
  value: ApplicationStatus;
  onChange: (status: ApplicationStatus) => void;
  disabled?: boolean;
}

export function StatusSelect({ id, value, onChange, disabled }: StatusSelectProps) {
  return (
    <Select
      value={value}
      disabled={disabled}
      onValueChange={(selected) => {
        if (isApplicationStatus(selected)) {
          onChange(selected);
        }
      }}
    >
      <SelectTrigger id={id} className="w-full bg-card data-[size=default]:h-10 sm:w-44">
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper">
        <SelectGroup>
          {applicationStatuses.map((status) => (
            <SelectItem key={status} value={status}>
              <StatusBadge status={status} />
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
