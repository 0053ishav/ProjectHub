import type { InputHTMLAttributes } from "react";

export type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type">;

export function Checkbox({ className = "", ...props }: CheckboxProps) {
  return <input type="checkbox" data-slot="checkbox" className={["ui-checkbox", className].filter(Boolean).join(" ")} {...props} />;
}
