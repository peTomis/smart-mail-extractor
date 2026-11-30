import { Button } from "@/components/atoms/button";

/** Runs the extraction (again). In LLM mode it is a paid API call, and the button says so. */
export function ExtractButton({
  emailId,
  extracted,
  mode,
  action,
}: {
  emailId: string;
  extracted: boolean;
  mode: "llm" | "replay";
  action: (formData: FormData) => Promise<void>;
}) {
  const hint = mode === "llm" ? "Paid API call · edits stay with the previous extraction" : "Replays the recorded answer";
  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="emailId" value={emailId} />
      <Button type="submit" variant={extracted ? "secondary" : "primary"} title={hint}>
        {extracted ? "Extract again" : "Extract"}
      </Button>
      <span className="text-xs text-fg-subtle">{hint}</span>
    </form>
  );
}
