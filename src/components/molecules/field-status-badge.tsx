import { Badge, type BadgeTone } from "@/components/atoms/badge";
import type { FieldStatus } from "@/modules/validation/validate-extraction";

const STATUS: Record<FieldStatus, { tone: BadgeTone; label: string }> = {
  valid: { tone: "green", label: "Valid" },
  missing: { tone: "gray", label: "Missing" },
  invalid: { tone: "red", label: "Invalid" },
  contradictory: { tone: "amber", label: "Conflict" },
};

export function EditedBadge() {
  return (
    <Badge tone="blue" title="Changed by the operator. The model's value is kept in the history.">
      Edited
    </Badge>
  );
}

export function FieldStatusBadge({ status, edited }: { status: FieldStatus; edited: boolean }) {
  return (
    <span className="flex gap-1">
      <Badge tone={STATUS[status].tone}>{STATUS[status].label}</Badge>
      {edited && <EditedBadge />}
    </span>
  );
}
