import { FieldStatusBadge } from "@/components/molecules/field-status-badge";
import { FieldValue, formatValue } from "@/components/molecules/field-value";
import { IssueList } from "@/components/molecules/issue-list";
import { SourceQuote } from "@/components/molecules/source-quote";
import { FIELD_DESCRIPTIONS, FIELD_KINDS, type FieldName } from "@/modules/extraction/extraction.schema";
import type { FieldResult } from "@/modules/validation/validate-extraction";
import { FieldCorrectionForm, type CorrectionAction } from "./correction-form";
import { EditableRow } from "./editable-card";

/** One extracted field as the record shows it, in the shape shared by every field. */
export type FieldView = {
  value: unknown;
  sourceQuotes: string[];
  missingReason: string | null;
  alternatives: { value: unknown; source_quote: string }[];
};

/** "charge_date" → "Charge date". */
export const fieldLabel = (name: FieldName) => name.charAt(0).toUpperCase() + name.slice(1).replace(/_/g, " ");

/**
 * One field as a row: label, then the value with its evidence and checks, then its
 * status and Edit. A valid value needs no badge; an edited one shows the model's
 * original value.
 */
export function FieldRow({
  name,
  field,
  modelValue,
  result,
  edited,
  required,
  emailId,
  extractionId,
  action,
}: {
  name: FieldName;
  field: FieldView;
  /** What the model extracted, shown when the operator changed it. */
  modelValue: unknown;
  result: FieldResult;
  edited: boolean;
  /** Required for this request and not usable yet. */
  required: boolean;
  emailId: string;
  extractionId: number;
  action: CorrectionAction;
}) {
  const label = (
    <span className="text-sm text-fg-muted" title={FIELD_DESCRIPTIONS[name]}>
      {fieldLabel(name)}
    </span>
  );

  const view = (
    <div className="space-y-1.5">
      <p className="text-sm">
        {field.value === null ? (
          <span className="text-fg-subtle">{field.missingReason ?? "Not found"}</span>
        ) : (
          <FieldValue value={field.value} />
        )}
      </p>
      {edited && <p className="text-xs text-fg-subtle">Model&apos;s value: {formatValue(modelValue)}</p>}
      {field.sourceQuotes.map((q, i) => (
        <SourceQuote key={i} text={q} />
      ))}
      {field.alternatives.length > 0 && (
        <div className="space-y-1 text-sm">
          <p className="text-xs text-fg-muted">{field.value === null ? "Conflicting values in the email:" : "Also in the email:"}</p>
          {field.alternatives.map((a, i) => (
            <div key={i} className="space-y-0.5 pl-2">
              <span className="font-medium text-fg">{formatValue(a.value)}</span>
              <SourceQuote text={a.source_quote} />
            </div>
          ))}
        </div>
      )}
      <IssueList issues={result.issues} />
    </div>
  );

  const editor = (
    <FieldCorrectionForm
      refTo={{ emailId, extractionId, target: name }}
      kind={FIELD_KINDS[name]}
      current={field.value}
      alternatives={field.alternatives.map((a) => a.value)}
      edited={edited}
      action={action}
    />
  );

  const showStatus = result.status !== "valid" || result.issues.length > 0;
  return (
    <EditableRow
      label={label}
      aside={
        (showStatus || edited || required) && (
          <FieldStatusBadge status={result.status} edited={edited} required={required} hideValid={!showStatus} />
        )
      }
      view={view}
      editor={editor}
    />
  );
}
