import type { ComponentProps } from "react";

const VARIANTS = {
  // The main action of a state, such as Retry.
  primary: "bg-ink text-on-dark hover:bg-ink/90",
  // A low-emphasis action.
  secondary: "border-[1.5px] border-ink bg-surface text-ink hover:bg-page",
  // A destructive action, such as Delete.
  danger: "bg-accent-pink text-ink hover:bg-accent-pink/80",
} as const;

type ButtonProps = ComponentProps<"button"> & { variant?: keyof typeof VARIANTS };

export function Button({ variant = "primary", className = "", ...props }: ButtonProps) {
  return (
    <button
      type="button"
      className={`rounded-lg px-5 py-2.5 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink disabled:opacity-50 aria-disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}
