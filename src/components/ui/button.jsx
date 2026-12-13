import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  "font-sans inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-[11px] font-medium uppercase tracking-[0.06em] transition-all disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        default: 'bg-[#162238] text-white hover:bg-[#0F1829]',
        dark: 'bg-[#181818] text-white hover:bg-[#2E2E2E]',
        destructive:
          'bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40 dark:bg-destructive/60',
        outline:
          'border border-[#D8D7D3] bg-white text-[#181818] hover:border-[#162238] hover:bg-[#F0F2F6] hover:text-[#181818]',
        secondary: 'bg-[#F0F2F6] text-[#181818] hover:bg-[#E5E5E2]',
        ghost: 'hover:bg-[#F0F2F6] hover:text-[#181818]',
        link: 'text-[#162238] underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-9 px-4 py-2 has-[>svg]:px-4',
        sm: 'h-9 rounded-full px-4 has-[>svg]:px-4',
        lg: 'h-9 rounded-full px-4 has-[>svg]:px-4',
        icon: 'size-9 rounded-full',
        'icon-sm': 'size-9 rounded-full',
        'icon-lg': 'size-9 rounded-full',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

function Button({ className, variant, size, asChild = false, ...props }) {
  const Comp = asChild ? Slot : 'button';
  return <Comp className={cn(buttonVariants({ variant, size, className }))} {...props} />;
}

export { Button, buttonVariants };
