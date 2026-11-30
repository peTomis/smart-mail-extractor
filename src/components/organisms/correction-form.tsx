"use client";

import { useActionState, useEffect } from "react";
import { Button } from "@/components/atoms/button";
import { Input } from "@/components/atoms/input";
import { formatValue } from "@/components/molecules/field-value";
import type { FieldKind } from "@/modules/extraction/extraction.schema";
import { useEditMode } from "./editable-card";

/** What a correction Server Action returns to the form: an error, or when it saved. */
export type CorrectionState = { error: string | null; savedAt: number | null };
const INITIAL: CorrectionState = { error: null, savedAt: null };

/** Leaves edit mode once a correction has been saved. */
function useCloseOnSave(state: CorrectionState) {
  const editMode = useEditMode();
  useEffect(() => {
    if (state.savedAt !== null) editMode?.close();
  }, [state.savedAt]); // eslint-disable-line react-hooks/exhaustive-deps -- react to a new save only
  return editMode;
}

/** Undoes the operator's changes: the field goes back to what the model extracted. */
function RestoreButton({ disabled }: { disabled: boolean }) {
  return (
    <button type="submit" name="revert" value="1" disabled={disabled} className="text-xs text-fg-muted underline hover:text-fg disabled:opacity-50">
      Restore the model&apos;s value
    </button>
  );
}

function CancelButton({ disabled }: { disabled: boolean }) {
  const editMode = useEditMode();
  if (!editMode) return null;
  return (
    <Button type="button" variant="secondary" onClick={editMode.close} disabled={disabled}>
      Cancel
    </Button>
  );
}
export type CorrectionAction = (state: CorrectionState, formData: FormData) => Promise<CorrectionState>;

/** Identifies what is being corrected; sent with every submission. */
export type CorrectionTargetRef = { emailId: string; extractionId: number; target: string };

function Hidden({ refTo }: { refTo: CorrectionTargetRef }) {
  return (
    <>
      <input type="hidden" name="emailId" value={refTo.emailId} />
      <input type="hidden" name="extractionId" value={refTo.extractionId} />
      <input type="hidden" name="target" value={refTo.target} />
    </>
  );
}

/**
 * Correction of one field: type a value, pick one of the conflicting values found
 * in the email, or say the value is not in the email. Each choice is saved as a
 * correction; the model's answer stays untouched.
 */
export function FieldCorrectionForm({
  refTo,
  kind,
  current,
  alternatives,
  edited,
  action,
}: {
  refTo: CorrectionTargetRef;
  kind: FieldKind;
  current: unknown;
  alternatives: readonly unknown[];
  /** The operator already changed this field: offer to go back to the model's value. */
  edited: boolean;
  action: CorrectionAction;
}) {
  const [state, formAction, pending] = useActionState(action, INITIAL);
  useCloseOnSave(state);
  const amount = kind === "amount" ? (current as { amount: number; currency: string | null } | null) : null;
  const text = kind === "amount" ? (amount ? String(amount.amount) : "") : current === null ? "" : formatValue(current);

  return (
    <form action={formAction} className="space-y-2">
      <Hidden refTo={refTo} />
      {alternatives.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-fg-muted">Use a value from the email:</span>
          {alternatives.map((alt, i) => (
            <Button key={i} type="submit" variant="secondary" name="alternative" value={JSON.stringify(alt)} disabled={pending}>
              {formatValue(alt)}
            </Button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Input
          name="value"
          type={kind === "date" ? "date" : kind === "count" ? "number" : "text"}
          defaultValue={text}
          placeholder={kind === "list" ? "ACC-12345, ACC-67890" : "Correct value"}
          aria-label="Correct value"
          className="min-w-48 flex-1"
        />
        {kind === "amount" && <Input name="currency" defaultValue={amount?.currency ?? ""} placeholder="EUR" aria-label="Currency" className="w-20" />}
        <Button type="submit" disabled={pending}>
          Save
        </Button>
        <Button type="submit" name="clear" value="1" variant="danger" disabled={pending}>
          Not in the email
        </Button>
        <CancelButton disabled={pending} />
      </div>
      {edited && <RestoreButton disabled={pending} />}
      {state.error && <p className="text-sm text-danger">{state.error}</p>}
    </form>
  );
}

/** Correction of the primary and secondary intents. */
export function IntentCorrectionForm({
  refTo,
  intents,
  primary,
  secondary,
  edited,
  action,
}: {
  refTo: Omit<CorrectionTargetRef, "target">;
  intents: readonly string[];
  primary: string;
  secondary: readonly string[];
  /** Which of the two the operator already changed. */
  edited: { primary: boolean; secondary: boolean };
  action: CorrectionAction;
}) {
  const [state, formAction, pending] = useActionState(action, INITIAL);
  useCloseOnSave(state);
  return (
    <div className="space-y-2">
      <form action={formAction} className="flex flex-wrap items-center gap-2 text-sm">
        <Hidden refTo={{ ...refTo, target: "intent.primary" }} />
        <label className="text-fg-muted" htmlFor="primary-intent">
          Primary
        </label>
        <select id="primary-intent" name="value" defaultValue={primary} className="rounded-md border border-line-strong bg-surface px-2 py-1 text-sm text-fg">
          {intents.map((i) => (
            <option key={i}>{i}</option>
          ))}
        </select>
        <Button type="submit" disabled={pending}>
          Save
        </Button>
        {edited.primary && <RestoreButton disabled={pending} />}
      </form>
      <form action={formAction} className="flex flex-wrap items-start gap-2 text-sm">
        <Hidden refTo={{ ...refTo, target: "intent.secondary" }} />
        <label className="text-fg-muted" htmlFor="secondary-intents">
          Secondary
        </label>
        <select
          id="secondary-intents"
          name="values"
          multiple
          size={4}
          defaultValue={[...secondary]}
          className="rounded-md border border-line-strong bg-surface px-2 py-1 text-sm text-fg"
        >
          {intents.map((i) => (
            <option key={i}>{i}</option>
          ))}
        </select>
        <Button type="submit" disabled={pending}>
          Save
        </Button>
        {edited.secondary && <RestoreButton disabled={pending} />}
      </form>
      <CancelButton disabled={pending} />
      {state.error && <p className="text-sm text-danger">{state.error}</p>}
    </div>
  );
}
