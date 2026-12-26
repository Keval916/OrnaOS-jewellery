import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold transition-all duration-150 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-indigo-500/25 disabled:pointer-events-none disabled:opacity-50 cursor-pointer",
  {
    variants: {
      variant: {
        default:
          "bg-gradient-to-b from-[#554DF0] to-[#463DD9] text-white shadow-[0_1px_2px_rgba(79,70,229,0.25),0_4px_12px_rgba(79,70,229,0.18)] hover:from-[#4C44E5] hover:to-[#3D35C7]",
        destructive:
          "bg-gradient-to-b from-red-500 to-red-600 text-white shadow-[0_1px_2px_rgba(220,38,38,0.25)] hover:from-red-600 hover:to-red-700",
        outline:
          "border border-slate-200/90 bg-white text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:bg-slate-50 hover:border-slate-300 hover:text-slate-900",
        secondary:
          "bg-slate-100/90 text-slate-800 hover:bg-slate-200/80 border border-slate-200/50",
        ghost: "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900",
        gold:
          "bg-gradient-to-b from-[#D2AB62] to-[#BC9142] text-white shadow-[0_1px_2px_rgba(200,159,83,0.35),0_4px_12px_rgba(200,159,83,0.2)] hover:from-[#C79E52] hover:to-[#AB8137]",
      },
      size: {
        default: "h-9.5 px-4 py-2",
        sm: "h-8.5 rounded-lg px-3 text-xs",
        lg: "h-11 rounded-xl px-6 text-[15px]",
        icon: "h-9.5 w-9.5",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  }
);
Button.displayName = "Button";
