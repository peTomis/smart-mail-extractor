import { FieldStatusBadge } from "@/components/molecules/field-status-badge";
import { FieldValue, formatValue } from "@/components/molecules/field-value";
import { IssueList } from "@/components/molecules/issue-list";
import { SourceQuote } from "@/components/molecules/source-quote";
import { FIELD_DESCRIPTIONS, FIELD_KINDS, type FieldName } from "@/modules/extraction/extraction.schema";
import type { FieldResult } from "@/modules/validation/validate-extraction";
import { FieldCorrectionForm, type CorrectionAction } from "./correction-form";
import { EditableCard } from "./editable-card";

/** One extracted field as the record shows it, in the shape shared by every field. */
export type FieldView = {
  value: unknown;
  sourceQuotes: string[];
  missingReason: string | null;
  alternatives: { value: unknown; source_quote: string }[];
};

/**
 * Everything about one field: value, evidence and checks; "Edit" switches the card
 * to a form. An edited field shows the model's original value next to the new one.
 */
export function FieldCard({
  name,
  field,
  modelValue,
  result,
  edited,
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
  emailId: string;
  extractionId: number;
  action: CorrectionAction;
}) {
  const header = (
    <>
      <h3 className="text-sm font-medium text-fg">{name.replace(/_/g, " ")}</h3>
      <p className="text-xs text-fg-subtle">{FIELD_DESCRIPTIONS[name]}</p>
    </>
  );

  const view = (
    <div className="space-y-2">
      <p className="text-sm">
        <FieldValue value={field.value} />
        {field.value === null && field.missingReason && <span className="ml-2 text-fg-subtle">({field.missingReason})</span>}
      </p>
      {edited && <p className="text-xs text-fg-subtle">Model&apos;s value: {formatValue(modelValue)}</p>}
      {field.sourceQuotes.map((q, i) => (
        <SourceQuote key={i} text={q} />
      ))}
      {field.alternatives.length > 0 && (
        <div className="space-y-1 text-sm">
          <p className="text-fg-muted">{field.value === null ? "Conflicting values in the email:" : "Also in the email:"}</p>
          {field.alternatives.map((a, i) => (
            <div key={i} className="pl-2">
              <span className="font-medium">{formatValue(a.value)}</span>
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

  return <EditableCard header={header} badges={<FieldStatusBadge status={result.status} edited={edited} />} view={view} editor={editor} />;
}
