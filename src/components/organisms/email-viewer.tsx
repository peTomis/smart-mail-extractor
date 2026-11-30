/**
 * The text of the email as received. The latest message is what the model extracts
 * from; the quoted history is context, shown folded.
 */
export function EmailViewer({ latestMessage, quotedHistory }: { latestMessage: string; quotedHistory: string | null }) {
  return (
    <article className="rounded-lg border border-line bg-surface">
      <h2 className="border-b border-line px-4 py-3 text-sm font-semibold text-fg">Message</h2>
      <div className="px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap text-fg">{latestMessage}</div>
      {quotedHistory && (
        <details className="border-t border-line text-sm">
          <summary className="cursor-pointer px-4 py-2 text-xs text-fg-muted select-none">Earlier messages (quoted)</summary>
          <div className="px-4 pb-3 whitespace-pre-wrap text-fg-muted">{quotedHistory}</div>
        </details>
      )}
    </article>
  );
}
