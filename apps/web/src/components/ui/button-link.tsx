import Link, { type LinkProps } from "next/link";
import type { AnchorHTMLAttributes, ReactNode } from "react";

type ButtonLinkProps = LinkProps & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, keyof LinkProps> & {
  children: ReactNode;
  variant?: "default" | "secondary" | "outline" | "ghost";
  size?: "default" | "sm";
};

export function ButtonLink({
  className = "",
  variant = "default",
  size = "default",
  children,
  ...props
}: ButtonLinkProps) {
  return (
    <Link
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={["ui-button", className].filter(Boolean).join(" ")}
      {...props}
    >
      {children}
    </Link>
  );
}
