const FIELD = "rounded-md border border-line-strong bg-surface px-2 py-1 text-sm text-fg placeholder:text-fg-subtle focus:border-fg-subtle focus:outline-none";

export function Input({ className = "", ...props }: React.ComponentProps<"input">) {
  return <input {...props} className={`${FIELD} ${className}`} />;
}

export function Select({ className = "", ...props }: React.ComponentProps<"select">) {
  return <select {...props} className={`${FIELD} ${className}`} />;
}
