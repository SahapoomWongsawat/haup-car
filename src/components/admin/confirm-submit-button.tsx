'use client';

import type { MouseEvent, ReactNode } from 'react';
import { Button, type ButtonProps } from '@/components/ui/button';

export function ConfirmSubmitButton({ confirmMessage, children, ...props }: Omit<ButtonProps, 'type' | 'onClick'> & {
  confirmMessage?: string;
  children: ReactNode;
}) {
  function confirm(event: MouseEvent<HTMLButtonElement>) {
    if (confirmMessage && !window.confirm(confirmMessage)) event.preventDefault();
  }

  return <Button {...props} type="submit" onClick={confirm}>{children}</Button>;
}
