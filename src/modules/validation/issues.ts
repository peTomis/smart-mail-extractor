/**
 * A problem found by a deterministic check.
 *
 * - `error`: the value is wrong (bad checksum, impossible date, value not found in
 *   the quoted text). The field is shown as invalid.
 * - `warning`: the value needs a human look but is not necessarily wrong (an
 *   amount in another currency, an ambiguous date, a quote the code cannot parse).
 */
export type Issue = {
  severity: "error" | "warning";
  code: string;
  message: string;
};

export const error = (code: string, message: string): Issue => ({ severity: "error", code, message });
export const warning = (code: string, message: string): Issue => ({ severity: "warning", code, message });

export const hasErrors = (issues: readonly Issue[]) => issues.some((i) => i.severity === "error");
