import { useRef, useState, type ReactNode, type RefObject } from 'react';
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
  /** Gets focus after deleting, if the trigger disappears along with the item. */
  focusAfterDelete?: RefObject<HTMLElement | null>;
}

export function ConfirmDeleteDialog({
  trigger,
  title,
  description,
  isPending,
  onConfirm,
  focusAfterDelete,
}: ConfirmDeleteDialogProps) {
  const [open, setOpen] = useState(false);
  const deleted = useRef(false);

  async function confirm() {
    try {
      await onConfirm();
      deleted.current = true;
      setOpen(false);
    } catch (error) {
      toast.error(
        error instanceof ApiError ? error.message : 'Something went wrong. Please try again.',
      );
    }
  }

  // By default, closing the dialog gives focus back to the trigger.
  function moveFocus(event: Event) {
    if (deleted.current && focusAfterDelete) {
      event.preventDefault();
      focusAfterDelete.current?.focus();
    }
  }

  return (
    // Can't be closed while deleting, so the result is never a surprise.
    <AlertDialog open={open} onOpenChange={(next) => !isPending && setOpen(next)}>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent onCloseAutoFocus={moveFocus}>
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
            className="bg-destructive text-white hover:brightness-90"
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
