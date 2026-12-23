import { type ButtonHTMLAttributes, forwardRef } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "md" | "sm";

const VARIANT_CLASSES: Record<Variant, string> = {
  primary:
    "bg-action text-white hover:bg-action-hover disabled:bg-gray-300 disabled:text-body",
  secondary:
    "border border-gray-300 bg-card text-heading hover:bg-gray-100 disabled:text-muted disabled:hover:bg-card",
  ghost: "text-heading hover:bg-gray-100",
  danger:
    "bg-danger-fill text-white hover:bg-red-700 disabled:bg-gray-300 disabled:text-body",
};

const SIZE_CLASSES: Record<Size, string> = {
  md: "h-11 px-[18px] text-[15px]",
  sm: "h-9 px-3 text-sm",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = "secondary",
      size = "md",
      className = "",
      type = "button",
      ...props
    },
    ref,
  ) => (
    <button
      ref={ref}
      type={type}
      className={`inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium focus-ring disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    />
  ),
);
Button.displayName = "Button";
