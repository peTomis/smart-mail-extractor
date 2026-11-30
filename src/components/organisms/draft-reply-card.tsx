"use client";

import { useState } from "react";
import { Button } from "@/components/atoms/button";
import type { DraftReply } from "@/modules/reply/draft-reply";

/**
 * The suggested reply. The operator can edit the text before copying it; nothing is
 * sent from here. When a field is edited, the page re-renders and the draft is
 * rebuilt (the `key` resets the text area to the new draft).
 */
export function DraftReplyCard({ draft }: { draft: DraftReply }) {
  const [copied, setCopied] = useState(false);
  if (draft.kind === "none") {
    return (
      <section className="rounded-lg border border-line bg-surface p-4">
        <h2 className="mb-1 text-sm font-semibold text-fg">Draft reply</h2>
        <p className="text-sm text-fg-muted">{draft.reason}</p>
      </section>
    );
  }

  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <section className="rounded-lg border border-line bg-surface">
      <form onSubmit={(e) => e.preventDefault()}>
        <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-fg">Draft reply</h2>
          <Button
            type="button"
            variant="primary"
            className="px-2.5 py-1 text-xs"
            onClick={(e) => copy((e.currentTarget.form?.elements.namedItem("reply") as HTMLTextAreaElement).value)}
          >
            {copied ? "Copied ✓" : "Copy"}
          </Button>
        </div>
        <textarea
          key={draft.text}
          name="reply"
          defaultValue={draft.text}
          rows={Math.min(16, draft.text.split("\n").length + 1)}
          aria-label="Draft reply"
          className="block w-full resize-y border-0 bg-surface px-4 py-3 text-sm leading-relaxed text-fg focus:outline-none"
        />
        <p className="border-t border-line px-4 py-2 text-xs text-fg-subtle">Built from the checked values only. Edit it as needed; nothing is sent from here.</p>
      </form>
    </section>
  );
}
