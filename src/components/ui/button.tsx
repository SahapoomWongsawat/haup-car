import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils/cn';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-medium transition-all disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        primary: 'bg-brand-primary text-white shadow-soft hover:bg-brand-navy',
        secondary: 'bg-brand-light text-brand-primary hover:bg-brand-secondary/20',
        outline: 'border border-brand-primary/20 bg-white text-brand-primary hover:bg-brand-light',
        ghost: 'text-brand-primary hover:bg-brand-light',
        danger: 'bg-danger text-white hover:bg-danger/90',
      },
      size: { sm: 'h-9 px-3', md: 'h-11 px-5', lg: 'h-12 px-7 text-base' },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

export interface ButtonProps extends React.ComponentProps<'button'>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : 'button';
  return <Comp className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
export { buttonVariants };
