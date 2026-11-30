/** The excerpt of the email a value was taken from. */
export function SourceQuote({ text }: { text: string | null }) {
  if (!text) return null;
  return <blockquote className="border-l-2 border-line-strong pl-2 text-sm whitespace-pre-wrap text-fg-muted italic">“{text}”</blockquote>;
}
