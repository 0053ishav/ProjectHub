import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva("inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap transition-colors [&>svg]:size-3 [&>svg]:pointer-events-none", {
  variants: {
    variant: {
      default: "border-[var(--accent)]/25 bg-[var(--accent-soft)] text-[var(--accent)]",
      secondary: "border-[var(--line)] bg-[var(--surface-hover)] text-[var(--muted-strong)]",
      destructive: "border-[var(--danger)]/25 bg-[var(--danger-bg)] text-[var(--danger)]",
      outline: "border-[var(--line-strong)] bg-transparent text-[var(--muted-strong)]",
      success: "border-[var(--success)]/25 bg-[var(--success-bg)] text-[var(--success)]",
      warning: "border-[var(--warning)]/25 bg-[var(--warning-bg)] text-[var(--warning)]",
    },
  },
  defaultVariants: { variant: "default" },
});

function Badge({ className, variant, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}
export { Badge, badgeVariants };
