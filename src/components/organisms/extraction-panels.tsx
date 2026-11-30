import { Badge } from "@/components/atoms/badge";
import { EditedBadge } from "@/components/molecules/field-status-badge";
import { IssueList } from "@/components/molecules/issue-list";
import {
  COMMON_FIELDS,
  FIELDS_BY_INTENT,
  INTENTS,
  type ExtractionOutput,
  type FieldName,
} from "@/modules/extraction/extraction.schema";
import type { BuiltRecord } from "@/modules/record/record";
import { IntentCorrectionForm, type CorrectionAction } from "./correction-form";
import { EditableCard } from "./editable-card";
import { FieldRow, fieldLabel, type FieldView } from "./field-row";

function fieldView(output: ExtractionOutput, name: FieldName): FieldView {
  if (name === "account_ids") {
    const { values, missing_reason } = output.fields.account_ids;
    return {
      value: values.length > 0 ? values.map((v) => v.value) : null,
      sourceQuotes: values.map((v) => v.source_quote).filter((q) => q !== ""),
      missingReason: missing_reason,
      alternatives: [],
    };
  }
  const f = output.fields[name];
  return { value: f.value, sourceQuotes: f.source_quote ? [f.source_quote] : [], missingReason: f.missing_reason, alternatives: f.alternatives };
}

export type FieldGroups = {
  /** Invalid, in conflict, with a warning, or required and not usable: look at these first. */
  attention: FieldName[];
  /** Found and passed every check. */
  found: FieldName[];
  /** Not in the email, and not required. */
  notFound: FieldName[];
  /** Required for the request and not usable yet. */
  required: Set<FieldName>;
};

/**
 * Sorts the fields shown for an email by what they need from the operator, and
 * alphabetically by label within each group. Shown: the fields of the email's
 * intents, plus any other field the model found.
 */
export function groupFields(record: BuiltRecord & { output: ExtractionOutput }): FieldGroups {
  const { output, validation } = record;
  const { primary, secondary } = output.intent;
  const relevant = new Set<FieldName>([...COMMON_FIELDS, ...[primary, ...secondary].flatMap((i) => FIELDS_BY_INTENT[i])]);
  const required = new Set<FieldName>(validation!.unmetRequirements.flatMap((r) => r.anyOf));
  const shown = (Object.keys(output.fields) as FieldName[])
    .filter((n) => relevant.has(n) || validation!.fields[n].status !== "missing")
    .sort((a, b) => fieldLabel(a).localeCompare(fieldLabel(b)));

  const groups: FieldGroups = { attention: [], found: [], notFound: [], required };
  for (const name of shown) {
    const { status, issues } = validation!.fields[name];
    if (required.has(name) || status === "invalid" || status === "contradictory" || (status === "valid" && issues.length > 0)) groups.attention.push(name);
    else if (status === "valid") groups.found.push(name);
    else groups.notFound.push(name);
  }
  return groups;
}

const Card = ({ children, tone = "default", className = "" }: { children: React.ReactNode; tone?: "default" | "danger"; className?: string }) => (
  <section
    className={`rounded-lg border ${tone === "danger" ? "border-danger-line bg-danger-soft text-danger" : "border-line bg-surface"} ${className}`}
  >
    {children}
  </section>
);

type PanelProps = { emailId: string; record: BuiltRecord | null; correctAction: CorrectionAction };

function Meta({ record }: { record: BuiltRecord }) {
  const { extraction } = record;
  return (
    <p className="text-xs text-fg-subtle">
      Extracted {extraction.createdAt.slice(0, 16).replace("T", " ")} UTC · {extraction.model} · {extraction.provider}
    </p>
  );
}

/**
 * What the email is about, in one card: the intent (editable) with its rationale,
 * and the summary. Missing required data comes first, as an alert.
 */
export function ExtractionOverview({ emailId, record, correctAction }: PanelProps) {
  if (!record) {
    return (
      <Card className="p-4">
        <p className="text-sm text-fg-muted">This email has not been extracted yet. Use “Extract” at the top right.</p>
      </Card>
    );
  }

  const { extraction, output, validation, origins } = record;
  if (output === null || validation === null) {
    return (
      <Card tone="danger" className="space-y-2 p-4">
        <p className="text-sm font-medium">The extraction failed</p>
        <p className="text-sm">{extraction.error}</p>
        <Meta record={record} />
        {extraction.rawOutput && (
          <details className="text-xs">
            <summary className="cursor-pointer">Raw answer</summary>
            <pre className="mt-2 overflow-x-auto rounded bg-surface p-2 text-fg">{extraction.rawOutput}</pre>
          </details>
        )}
      </Card>
    );
  }

  const model = extraction.output!;
  const intentEdited = { primary: origins["intent.primary"] === "operator", secondary: origins["intent.secondary"] === "operator" };

  return (
    <div className="space-y-3">
      {validation.unmetRequirements.length > 0 && (
        <Card tone="danger" className="space-y-1 p-4">
          <p className="text-sm font-medium">Missing required data</p>
          <p className="text-sm">
            {validation.unmetRequirements.map((req) => req.anyOf.map((n) => fieldLabel(n).toLowerCase()).join(" or ")).join("; ")}. The draft
            reply asks the customer for it.
          </p>
        </Card>
      )}

      <Card className="divide-y divide-line">
        <div className="p-4">
          <EditableCard
            header={
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-fg-subtle">Intent</span>
                <span className="text-base font-semibold text-fg">{output.intent.primary}</span>
                {output.intent.secondary.map((i) => (
                  <Badge key={i} tone="gray">
                    + {i}
                  </Badge>
                ))}
              </div>
            }
            badges={(intentEdited.primary || intentEdited.secondary) && <EditedBadge />}
            view={
              <div className="space-y-1">
                <p className="text-sm text-fg-muted">{output.intent.rationale}</p>
                {(intentEdited.primary || intentEdited.secondary) && (
                  <p className="text-xs text-fg-subtle">
                    Model&apos;s intent: {model.intent.primary}
                    {model.intent.secondary.length > 0 && ` + ${model.intent.secondary.join(", ")}`}
                  </p>
                )}
              </div>
            }
            editor={
              <IntentCorrectionForm
                refTo={{ emailId, extractionId: extraction.id }}
                intents={INTENTS}
                primary={output.intent.primary}
                secondary={output.intent.secondary}
                edited={intentEdited}
                action={correctAction}
              />
            }
          />
        </div>
        <div className="space-y-2 p-4">
          <p className="text-xs text-fg-subtle">Summary</p>
          <p className="text-sm text-fg">{output.summary}</p>
          <Meta record={record} />
        </div>
      </Card>
      <IssueList issues={validation.issues} />
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <h3 className="bg-surface-muted px-4 py-2 text-xs font-medium tracking-wide text-fg-subtle uppercase">{title}</h3>
      <div className="divide-y divide-line">{children}</div>
    </div>
  );
}

/**
 * The extracted fields as one list, grouped by what they need: attention first,
 * then the values found, then (folded) the ones not in the email.
 */
export function ExtractionFields({ emailId, record, correctAction }: PanelProps) {
  if (!record || record.output === null || record.validation === null) {
    return (
      <Card className="p-4">
        <p className="text-sm text-fg-muted">No fields: {record ? "the extraction failed" : "the email has not been extracted yet"}.</p>
      </Card>
    );
  }

  const { extraction, output, validation, origins } = record;
  const model = extraction.output!;
  const groups = groupFields({ ...record, output });
  const row = (name: FieldName) => (
    <FieldRow
      key={name}
      name={name}
      field={fieldView(output, name)}
      modelValue={fieldView(model, name).value}
      result={validation.fields[name]}
      edited={origins[name] === "operator"}
      required={groups.required.has(name)}
      emailId={emailId}
      extractionId={extraction.id}
      action={correctAction}
    />
  );
  const counts = [
    `${groups.found.length} found`,
    groups.attention.length > 0 ? `${groups.attention.length} ${groups.attention.length === 1 ? "needs" : "need"} attention` : null,
    `${groups.notFound.length} not in the email`,
  ].filter(Boolean);

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3">
        <h2 className="text-sm font-semibold text-fg">Extracted data</h2>
        <p className="text-xs text-fg-subtle">{counts.join(" · ")}</p>
      </div>
      {groups.attention.length > 0 && <Group title="Needs attention">{groups.attention.map(row)}</Group>}
      {groups.found.length > 0 && <Group title="Found">{groups.found.map(row)}</Group>}
      {groups.notFound.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer bg-surface-muted px-4 py-2 text-xs font-medium tracking-wide text-fg-subtle uppercase select-none">
            Not in the email ({groups.notFound.length})
          </summary>
          <div className="divide-y divide-line">{groups.notFound.map(row)}</div>
        </details>
      )}
    </Card>
  );
}
