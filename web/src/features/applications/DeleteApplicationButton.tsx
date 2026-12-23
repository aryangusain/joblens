import { Trash2 } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { ConfirmDeleteDialog } from '@/components/ConfirmDeleteDialog';
import { Button } from '@/components/ui/button';
import { listPath } from './listPath';
import { useDeleteApplication, type Application } from './useApplications';

export function DeleteApplicationButton({ application }: { application: Application }) {
  const navigate = useNavigate();
  const { state } = useLocation();
  const deleteApplication = useDeleteApplication(application.id);

  async function confirmDelete() {
    await deleteApplication.mutateAsync();
    toast.success('Application deleted');
    // Replaces this page in the history, as there is nothing to go back to.
    await navigate(listPath(state), { replace: true });
  }

  return (
    <ConfirmDeleteDialog
      trigger={
        <Button variant="outline" size="lg">
          <Trash2 aria-hidden="true" />
          Delete
        </Button>
      }
      title="Delete this application?"
      description={`${application.role} at ${application.company}, with its history, reminders and analysis, will be deleted. This can't be undone.`}
      isPending={deleteApplication.isPending}
      onConfirm={confirmDelete}
    />
  );
}
