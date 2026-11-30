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

export function FieldStatusBadge({
  status,
  edited,
  required = false,
  hideValid = false,
}: {
  status: FieldStatus;
  edited: boolean;
  /** Required for the request and not usable yet. */
  required?: boolean;
  /** Valid values are the norm: the list can leave their badge out. */
  hideValid?: boolean;
}) {
  return (
    <span className="flex gap-1">
      {required && (
        <Badge tone="red" title="Required for this request: the reply asks the customer for it">
          Required
        </Badge>
      )}
      {!(hideValid && status === "valid") && !(required && status === "missing") && <Badge tone={STATUS[status].tone}>{STATUS[status].label}</Badge>}
      {edited && <EditedBadge />}
    </span>
  );
}
