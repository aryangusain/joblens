import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { ApiError } from '@/lib/apiClient';

interface ConfirmDeleteDialogProps {
  /** The button that opens the dialog. */
  trigger: ReactNode;
  title: string;
  description: string;
  isPending: boolean;
  /** Deletes. If it throws, the dialog stays open and shows the error. */
  onConfirm: () => Promise<void>;
}

export function ConfirmDeleteDialog({
  trigger,
  title,
  description,
  isPending,
  onConfirm,
}: ConfirmDeleteDialogProps) {
  const [open, setOpen] = useState(false);

  async function confirm() {
    try {
      await onConfirm();
      setOpen(false);
    } catch (error) {
      toast.error(
        error instanceof ApiError ? error.message : 'Something went wrong. Please try again.',
      );
    }
  }

  return (
    // Can't be closed while deleting, so the result is never a surprise.
    <AlertDialog open={open} onOpenChange={(next) => !isPending && setOpen(next)}>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription className="min-w-0 wrap-anywhere">
            {description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel size="lg" disabled={isPending}>
            Cancel
          </AlertDialogCancel>
          {/* Not AlertDialogAction, which closes the dialog before the request ends. */}
          <Button
            size="lg"
            className="bg-destructive text-white hover:bg-destructive/90"
            disabled={isPending}
            onClick={confirm}
          >
            {isPending && <Spinner />}
            Delete
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
