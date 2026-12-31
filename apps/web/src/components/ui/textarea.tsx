import * as React from "react";
import { cn } from "@/lib/utils";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return <textarea data-slot="textarea" className={cn("flex min-h-24 w-full rounded-md border border-[var(--line)] bg-[var(--surface-raised)] px-3 py-2 text-sm text-[var(--text)] shadow-xs outline-none placeholder:text-[var(--muted)] focus-visible:border-[var(--line-strong)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]/20 disabled:cursor-not-allowed disabled:opacity-50", className)} {...props} />;
}
export { Textarea };
