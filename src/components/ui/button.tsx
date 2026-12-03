import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils/cn';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-all duration-200 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-secondary disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        primary: 'bg-linear-to-b from-brand-secondary to-brand-primary text-white shadow-md shadow-brand-primary/25 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-brand-secondary/30 hover:brightness-110',
        secondary: 'bg-brand-light text-brand-primary hover:bg-brand-secondary/15',
        outline: 'border border-brand-primary/15 bg-white text-brand-primary shadow-sm shadow-brand-navy/5 hover:-translate-y-0.5 hover:border-brand-secondary/40 hover:bg-brand-light',
        ghost: 'text-brand-primary hover:bg-brand-light',
        danger: 'bg-danger text-white shadow-sm hover:bg-danger/90',
      },
      size: { sm: 'h-9 px-3.5', md: 'h-11 px-5', lg: 'h-12 px-7 text-base' },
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
