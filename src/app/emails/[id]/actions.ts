"use server";

import { refresh } from "next/cache";
import { ZodError } from "zod";
import type { CorrectionState } from "@/components/organisms/correction-form";
import type { ReplyState } from "@/components/organisms/draft-reply-card";
import { isCorrectionTarget, parseCorrection } from "@/modules/record/correction-input";
import { getAppContext } from "@/workflows/app-context";
import { correctRecord, processEmail, saveReply } from "@/workflows/process-email";

/*
 * Server Actions of the email page. Each one is a public POST endpoint, so every
 * input is checked here before reaching the workflows. There is no login: the app
 * assumes a single operator (see README, Assumptions).
 */

const text = (v: FormDataEntryValue | null) => (typeof v === "string" ? v : undefined);

export async function correctAction(_state: CorrectionState, formData: FormData): Promise<CorrectionState> {
  const emailId = text(formData.get("emailId")) ?? "";
  const extractionId = Number(formData.get("extractionId"));
  const target = text(formData.get("target")) ?? "";
  if (!isCorrectionTarget(target) || !Number.isInteger(extractionId)) return { error: "Invalid request.", savedAt: null };

  // "Restore model's value", one of the conflicting values found in the email, or what the operator typed.
  const revert = formData.get("revert") === "1";
  let value: unknown = null;
  const alternative = text(formData.get("alternative"));
  if (revert) {
    // no value: the model's comes back
  } else if (alternative !== undefined) {
    try {
      value = JSON.parse(alternative);
    } catch {
      return { error: "Invalid value.", savedAt: null };
    }
  } else {
    const parsed = parseCorrection(target, {
      clear: formData.get("clear") === "1",
      value: text(formData.get("value")),
      currency: text(formData.get("currency")),
      values: formData.getAll("values").filter((v): v is string => typeof v === "string"),
    });
    if (!parsed.ok) return { error: parsed.error, savedAt: null };
    value = parsed.value;
  }

  try {
    const result = correctRecord(getAppContext().db, { emailId, extractionId, target, value, kind: revert ? "revert" : "set" });
    if (!result.ok) return { error: result.error, savedAt: null };
  } catch (err) {
    if (err instanceof ZodError) return { error: "This value does not have the right shape for this field.", savedAt: null };
    throw err;
  }
  refresh();
  // A new timestamp on every save lets the form leave edit mode.
  return { error: null, savedAt: Date.now() };
}

/** Saves the operator's reply, or goes back to the generated draft ("restore"). */
export async function replyAction(_state: ReplyState, formData: FormData): Promise<ReplyState> {
  const emailId = text(formData.get("emailId")) ?? "";
  const extractionId = Number(formData.get("extractionId"));
  if (!Number.isInteger(extractionId)) return { error: "Invalid request.", savedAt: null };
  const restore = formData.get("restore") === "1";
  const reply = text(formData.get("reply"));
  if (!restore && reply === undefined) return { error: "Invalid request.", savedAt: null };

  const result = saveReply(getAppContext().db, { emailId, extractionId, text: restore ? null : reply! });
  if (!result.ok) return { error: result.error, savedAt: null };
  refresh();
  return { error: null, savedAt: Date.now() };
}

export async function reextractAction(formData: FormData): Promise<void> {
  const emailId = text(formData.get("emailId")) ?? "";
  await processEmail(getAppContext(), emailId);
  refresh();
}
