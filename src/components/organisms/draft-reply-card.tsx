"use client";

import { useActionState, useState } from "react";
import { Badge } from "@/components/atoms/badge";
import { Button } from "@/components/atoms/button";
import { EditedBadge } from "@/components/molecules/field-status-badge";
import type { ReplyView } from "@/modules/reply/resolve-reply";

/** What the reply Server Action returns to the form: an error, or when it saved. */
export type ReplyState = { error: string | null; savedAt: number | null };
export type ReplyAction = (state: ReplyState, formData: FormData) => Promise<ReplyState>;
const INITIAL: ReplyState = { error: null, savedAt: null };

/**
 * The reply, handled like an extracted field: the generated draft first; "Edit"
 * lets the operator rewrite it, and the saved version is kept (with an Edited
 * badge) until they restore the generated one. If the generated draft changes
 * afterwards (a field was corrected), the operator's text stays and a notice offers
 * the new version. Nothing is sent from here.
 */
export function DraftReplyCard({
  reply,
  refTo,
  action,
}: {
  reply: ReplyView;
  /** The extraction the reply belongs to; null when there is none. */
  refTo: { emailId: string; extractionId: number } | null;
  action: ReplyAction;
}) {
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  const [state, formAction, pending] = useActionState(action, INITIAL);
  // Leave edit mode once a save went through (state adjusted during render, as the
  // React docs recommend, instead of in an effect).
  const [lastSave, setLastSave] = useState<number | null>(null);
  if (state.savedAt !== lastSave) {
    setLastSave(state.savedAt);
    if (state.savedAt !== null) setEditing(false);
  }

  if (reply.kind === "none") {
    return (
      <section className="rounded-lg border border-line bg-surface p-4">
        <h2 className="mb-1 text-sm font-semibold text-fg">Draft reply</h2>
        <p className="text-sm text-fg-muted">{reply.reason}</p>
      </section>
    );
  }

  const copy = async () => {
    await navigator.clipboard.writeText(reply.text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  const hidden = refTo && (
    <>
      <input type="hidden" name="emailId" value={refTo.emailId} />
      <input type="hidden" name="extractionId" value={refTo.extractionId} />
    </>
  );

  return (
    <section className="rounded-lg border border-line bg-surface">
      <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-fg">Draft reply</h2>
          {reply.edited ? <EditedBadge /> : <Badge tone="gray">Generated</Badge>}
        </div>
        {!editing && (
          <div className="flex items-center gap-1">
            {refTo && (
              <Button type="button" variant="ghost" className="px-2 py-0.5 text-xs" onClick={() => setEditing(true)}>
                Edit
              </Button>
            )}
            <Button type="button" variant="primary" className="px-2.5 py-1 text-xs" onClick={copy}>
              {copied ? "Copied ✓" : "Copy"}
            </Button>
          </div>
        )}
      </div>

      {reply.generatedChanged && !editing && (
        <form action={formAction} className="space-y-2 border-b border-line bg-surface-muted px-4 py-3 text-sm">
          {hidden}
          <p className="text-warning">
            {reply.generated === null
              ? "No reply is suggested any more for this email (its intent changed). Your text is kept."
              : "The generated draft has changed since you edited it (a field was corrected). Your text is kept."}
          </p>
          {reply.generated !== null && (
            <details>
              <summary className="cursor-pointer text-xs text-fg-muted">Show the new generated draft</summary>
              <div className="mt-2 rounded-md border border-line bg-surface p-3 whitespace-pre-wrap text-fg">{reply.generated}</div>
              <Button type="submit" name="restore" value="1" variant="secondary" className="mt-2 text-xs" disabled={pending}>
                Use the new draft instead of mine
              </Button>
            </details>
          )}
        </form>
      )}

      {editing ? (
        <form action={formAction}>
          {hidden}
          <textarea
            name="reply"
            defaultValue={reply.text}
            rows={Math.min(18, reply.text.split("\n").length + 2)}
            aria-label="Reply"
            autoFocus
            className="block w-full resize-y border-0 bg-surface-muted px-4 py-3 text-sm leading-relaxed text-fg focus:outline-none"
          />
          <div className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3">
            <Button type="submit" disabled={pending}>
              Save
            </Button>
            <Button type="button" variant="secondary" onClick={() => setEditing(false)} disabled={pending}>
              Cancel
            </Button>
            {reply.edited && reply.generated !== null && (
              <button type="submit" name="restore" value="1" disabled={pending} className="text-xs text-fg-muted underline hover:text-fg disabled:opacity-50">
                Restore the generated draft
              </button>
            )}
          </div>
        </form>
      ) : (
        <div className="px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap text-fg">{reply.text}</div>
      )}

      {state.error && <p className="border-t border-line px-4 py-2 text-sm text-danger">{state.error}</p>}
      {!editing && (
        <p className="border-t border-line px-4 py-2 text-xs text-fg-subtle">
          {reply.edited ? "Edited by the operator." : "Generated from the checked values only."} Nothing is sent from here.
        </p>
      )}
    </section>
  );
}
