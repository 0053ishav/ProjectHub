import type { SelectHTMLAttributes } from "react";

export type SelectProps = SelectHTMLAttributes<HTMLSelectElement>;

export function Select({ className = "", ...props }: SelectProps) {
  return <select data-slot="select" className={["ui-select", className].filter(Boolean).join(" ")} {...props} />;
}
