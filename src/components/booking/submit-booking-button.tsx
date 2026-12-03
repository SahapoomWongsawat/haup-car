'use client';

import { useFormStatus } from 'react-dom';
import { CalendarCheck, LoaderCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Disables itself while the Server Action runs so a double click cannot send two requests. */
export function SubmitBookingButton({ label, pendingLabel, disabled }: { label: string; pendingLabel: string; disabled?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" className="w-full" disabled={pending || disabled} aria-busy={pending}>
      {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <CalendarCheck className="size-4" aria-hidden />}
      {pending ? pendingLabel : label}
    </Button>
  );
}
