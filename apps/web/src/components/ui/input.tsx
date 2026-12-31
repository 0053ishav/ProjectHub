import * as React from "react";
import { cn } from "@/lib/utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn("flex h-9 w-full min-w-0 rounded-md border border-[var(--line)] bg-[var(--surface-raised)] px-3 py-1 text-sm text-[var(--text)] shadow-xs outline-none transition-[color,box-shadow] placeholder:text-[var(--muted)] focus-visible:border-[var(--line-strong)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]/20 disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-[var(--danger)] aria-invalid:ring-2 aria-invalid:ring-[var(--danger)]/20", className)}
      {...props}
    />
  );
}
export { Input };
