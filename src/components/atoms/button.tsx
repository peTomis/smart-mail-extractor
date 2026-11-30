type Variant = "primary" | "secondary" | "danger" | "ghost";

const VARIANTS: Record<Variant, string> = {
  // Primary inverts the page colours: dark on light, light on dark.
  primary: "bg-fg text-surface hover:opacity-80",
  secondary: "bg-surface text-fg ring-1 ring-inset ring-line-strong hover:bg-hover",
  danger: "bg-surface text-danger ring-1 ring-inset ring-danger-line hover:bg-danger-soft",
  // For frequent, low-emphasis actions (e.g. "Edit" on every row).
  ghost: "text-fg-muted hover:bg-hover hover:text-fg",
};

export function Button({ variant = "primary", className = "", ...props }: React.ComponentProps<"button"> & { variant?: Variant }) {
  return (
    <button
      {...props}
      className={`inline-flex items-center rounded-md px-3 py-1.5 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
    />
  );
}
