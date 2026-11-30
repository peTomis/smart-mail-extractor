import type { DraftReply } from "./draft-reply";
import type { ReplyEdit } from "./reply.repository";

/*
 * What the reply card shows: the operator's text if they edited it, otherwise the
 * generated draft. The operator's text is never replaced automatically; if the
 * generated draft has changed since they edited it (e.g. a field was corrected and
 * a request disappeared), the card says so and offers the new version.
 */

export type ReplyView =
  | { kind: "none"; reason: string }
  | {
      kind: "reply";
      /** The text to show and copy. */
      text: string;
      /** The current generated draft; null when none is suggested (e.g. no_action). */
      generated: string | null;
      edited: boolean;
      /** The operator edited a version of the draft that is no longer the current one. */
      generatedChanged: boolean;
    };

export function resolveReply(generated: DraftReply, edit: ReplyEdit | null): ReplyView {
  const generatedText = generated.kind === "draft" ? generated.text : null;
  if (edit) {
    return { kind: "reply", text: edit.text, generated: generatedText, edited: true, generatedChanged: generatedText !== edit.basedOn };
  }
  if (generatedText === null) return { kind: "none", reason: generated.kind === "none" ? generated.reason : "" };
  return { kind: "reply", text: generatedText, generated: generatedText, edited: false, generatedChanged: false };
}
