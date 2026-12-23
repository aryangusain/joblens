import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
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
import { useDeleteApplication, type Application } from './useApplications';

export function DeleteApplicationButton({ application }: { application: Application }) {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const deleteApplication = useDeleteApplication(application.id);
  const { isPending } = deleteApplication;

  function confirmDelete() {
    deleteApplication.mutate(undefined, {
      onSuccess: () => {
        toast.success('Application deleted');
        // Replaces this page in the history, as there is nothing to go back to.
        void navigate('/applications', { replace: true });
      },
      onError: (error) => toast.error(error.message),
    });
  }

  return (
    // Can't be closed while deleting, so the result is never a surprise.
    <AlertDialog open={open} onOpenChange={(next) => !isPending && setOpen(next)}>
      <AlertDialogTrigger asChild>
        <Button variant="outline" size="lg">
          <Trash2 aria-hidden="true" />
          Delete
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this application?</AlertDialogTitle>
          <AlertDialogDescription className="min-w-0 wrap-anywhere">
            {application.role} at {application.company}, with its history and reminders, will be
            deleted. This can&apos;t be undone.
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
            onClick={confirmDelete}
          >
            {isPending && <Spinner />}
            Delete
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
