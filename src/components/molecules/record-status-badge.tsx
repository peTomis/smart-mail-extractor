import { Badge, type BadgeTone } from "@/components/atoms/badge";
import type { RecordStatus } from "@/modules/record/record";

/** A record status, or an email not extracted yet. */
export type InboxStatus = RecordStatus | "not_extracted";

const STATUS: Record<InboxStatus, { tone: BadgeTone; label: string; help: string }> = {
  // "Checks passed", not "Ready": the automatic checks cannot see comprehension
  // errors (a value from the wrong person, a wrong intent), and nobody has reviewed it yet.
  ready: { tone: "green", label: "Checks passed", help: "Every automatic check passed. Not reviewed by an operator yet" },
  needs_review: { tone: "amber", label: "Needs review", help: "Some value has an error, a conflict or a warning" },
  incomplete: { tone: "red", label: "Incomplete", help: "A required value is missing or invalid" },
  failed: { tone: "red", label: "Failed", help: "The extraction produced no usable output" },
  not_extracted: { tone: "gray", label: "Not extracted", help: "This email has not been extracted yet" },
};

export const RECORD_STATUS_LABELS = Object.fromEntries(Object.entries(STATUS).map(([k, v]) => [k, v.label])) as Record<InboxStatus, string>;

export function RecordStatusBadge({ status }: { status: InboxStatus }) {
  const s = STATUS[status];
  return (
    <Badge tone={s.tone} title={s.help}>
      {s.label}
    </Badge>
  );
}
