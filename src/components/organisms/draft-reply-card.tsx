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
      <section className="rounded-md border border-line bg-surface p-3">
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
    <section className="space-y-2 rounded-md border border-line bg-surface p-3">
      <form onSubmit={(e) => e.preventDefault()} className="space-y-2">
        <textarea
          key={draft.text}
          name="reply"
          defaultValue={draft.text}
          rows={Math.min(16, draft.text.split("\n").length + 1)}
          aria-label="Draft reply"
          className="w-full rounded-md border border-line-strong bg-surface p-2 font-mono text-sm text-fg focus:border-fg-subtle focus:outline-none"
        />
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-fg-subtle">Built from the checked values only. Review it before sending.</p>
          <Button
            type="button"
            variant="secondary"
            onClick={(e) => copy((e.currentTarget.form?.elements.namedItem("reply") as HTMLTextAreaElement).value)}
          >
            {copied ? "Copied" : "Copy"}
          </Button>
        </div>
      </form>
    </section>
  );
}
