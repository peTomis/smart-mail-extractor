/** Shows an extracted value: text, a number, an amount with its currency, or a list. */
export function formatValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (Array.isArray(value)) return value.length === 0 ? "—" : value.join(", ");
  if (typeof value === "object" && "amount" in value) {
    const { amount, currency } = value as { amount: number; currency: string | null };
    return `${amount.toFixed(2)} ${currency ?? "(no currency)"}`;
  }
  return String(value);
}

export function FieldValue({ value }: { value: unknown }) {
  const text = formatValue(value);
  return <span className={text === "—" ? "text-fg-subtle" : "font-medium text-fg"}>{text}</span>;
}
