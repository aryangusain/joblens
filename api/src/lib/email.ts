import { Resend } from 'resend';
import { env } from '../config/env';

const resend = new Resend(env.RESEND_API_KEY);

export interface Email {
  to: string;
  subject: string;
  text: string;
  // Resend drops a second send with the same key (for 24 hours), so a retried
  // job can't email the user twice.
  idempotencyKey: string;
}

export async function sendEmail(email: Email): Promise<void> {
  const { error } = await resend.emails.send(
    { from: env.EMAIL_FROM, to: email.to, subject: email.subject, text: email.text },
    { idempotencyKey: email.idempotencyKey },
  );
  // The SDK returns errors instead of throwing them. Throw, so the job fails
  // and BullMQ retries it. Only the code and status go in the message, because
  // Resend's message text can include the recipient's address, which we don't log.
  if (error) {
    throw new Error(`Resend failed to send email: ${error.name} (${error.statusCode})`);
  }
}
