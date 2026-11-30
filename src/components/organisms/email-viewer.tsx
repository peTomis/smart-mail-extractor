/**
 * The text of the email as received. The latest message is what the model extracts
 * from; the quoted history is context, shown folded.
 */
export function EmailViewer({ latestMessage, quotedHistory }: { latestMessage: string; quotedHistory: string | null }) {
  return (
    <article className="space-y-3">
      <h2 className="text-xs font-medium tracking-wide text-fg-subtle uppercase">Message</h2>
      <div className="rounded-md border border-line bg-surface p-4">
        <div className="text-sm leading-relaxed whitespace-pre-wrap text-fg">{latestMessage}</div>
      </div>
      {quotedHistory && (
        <details className="rounded-md border border-line bg-surface-muted p-4 text-sm">
          <summary className="cursor-pointer text-fg-muted">Earlier messages (quoted)</summary>
          <div className="mt-3 whitespace-pre-wrap text-fg-muted">{quotedHistory}</div>
        </details>
      )}
    </article>
  );
}
