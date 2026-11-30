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
import { FieldCard, type FieldView } from "./field-card";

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

/** Fields that matter for the email's intents come first; other fields only when the model found something. */
function fieldGroups(output: ExtractionOutput, record: BuiltRecord) {
  const { primary, secondary } = output.intent;
  const relevant = [...new Set<FieldName>([...COMMON_FIELDS, ...[primary, ...secondary].flatMap((i) => FIELDS_BY_INTENT[i])])];
  const others = (Object.keys(output.fields) as FieldName[]).filter(
    (name) => !relevant.includes(name) && record.validation!.fields[name].status !== "missing",
  );
  return { relevant, others };
}

const SectionTitle = ({ children }: { children: React.ReactNode }) => (
  <h2 className="text-xs font-medium tracking-wide text-fg-subtle uppercase">{children}</h2>
);

const Card = ({ children, tone = "default" }: { children: React.ReactNode; tone?: "default" | "danger" }) => (
  <section
    className={`space-y-2 rounded-md border p-3 ${tone === "danger" ? "border-danger-line bg-danger-soft text-danger" : "border-line bg-surface"}`}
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
 * What the email is about: the intent (editable), the summary, what is missing.
 * For an email not extracted, or whose extraction failed, it says so instead.
 */
export function ExtractionOverview({ emailId, record, correctAction }: PanelProps) {
  if (!record) {
    return (
      <Card>
        <p className="text-sm text-fg-muted">This email has not been extracted yet. Use “Extract” at the top right.</p>
      </Card>
    );
  }

  const { extraction, output, validation, origins } = record;
  if (output === null || validation === null) {
    return (
      <Card tone="danger">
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
    <div className="space-y-6">
      <div className="space-y-3">
        <SectionTitle>Intent</SectionTitle>
        <EditableCard
          header={
            <p className="text-sm">
              <span className="font-medium text-fg">{output.intent.primary}</span>
              {output.intent.secondary.length > 0 && <span className="text-fg-muted"> + {output.intent.secondary.join(", ")}</span>}
            </p>
          }
          badges={(intentEdited.primary || intentEdited.secondary) && <EditedBadge />}
          view={
            <div className="space-y-1">
              {(intentEdited.primary || intentEdited.secondary) && (
                <p className="text-xs text-fg-subtle">
                  Model&apos;s intent: {model.intent.primary}
                  {model.intent.secondary.length > 0 && ` + ${model.intent.secondary.join(", ")}`}
                </p>
              )}
              <p className="text-sm text-fg-muted">{output.intent.rationale}</p>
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

      <div className="space-y-3">
        <SectionTitle>Summary</SectionTitle>
        <Card>
          <p className="text-sm text-fg">{output.summary}</p>
          <Meta record={record} />
        </Card>
        {validation.unmetRequirements.length > 0 && (
          <Card tone="danger">
            <p className="text-sm font-medium">Missing required data: the reply must ask for it</p>
            <ul className="list-disc pl-5 text-sm">
              {validation.unmetRequirements.map((req, i) => (
                <li key={i}>{req.anyOf.map((n) => n.replace(/_/g, " ")).join(" or ")}</li>
              ))}
            </ul>
          </Card>
        )}
        <IssueList issues={validation.issues} />
      </div>
    </div>
  );
}

/** The extracted fields, each with its evidence and checks, editable. Relevant fields first. */
export function ExtractionFields({ emailId, record, correctAction }: PanelProps) {
  if (!record || record.output === null || record.validation === null) {
    return (
      <Card>
        <p className="text-sm text-fg-muted">No fields: {record ? "the extraction failed" : "the email has not been extracted yet"}.</p>
      </Card>
    );
  }

  const { extraction, output, validation, origins } = record;
  const model = extraction.output!;
  const { relevant, others } = fieldGroups(output, record);
  const card = (name: FieldName) => (
    <FieldCard
      key={name}
      name={name}
      field={fieldView(output, name)}
      modelValue={fieldView(model, name).value}
      result={validation.fields[name]}
      edited={origins[name] === "operator"}
      emailId={emailId}
      extractionId={extraction.id}
      action={correctAction}
    />
  );

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <SectionTitle>Fields</SectionTitle>
        <div className="space-y-2">{relevant.map(card)}</div>
      </div>
      {others.length > 0 && (
        <div className="space-y-3">
          <SectionTitle>Other values found</SectionTitle>
          <div className="space-y-2">{others.map(card)}</div>
        </div>
      )}
    </div>
  );
}
