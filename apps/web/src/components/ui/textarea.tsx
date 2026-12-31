import type { TextareaHTMLAttributes } from "react";

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement>;

export function Textarea({ className = "", ...props }: TextareaProps) {
  return <textarea data-slot="textarea" className={["ui-textarea", className].filter(Boolean).join(" ")} {...props} />;
}
