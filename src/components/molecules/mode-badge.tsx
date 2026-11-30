import { Badge } from "@/components/atoms/badge";

/** Always visible, so it is clear whether answers come from the model or from recordings. */
export function ModeBadge({ mode }: { mode: "llm" | "replay" }) {
  return mode === "llm" ? (
    <Badge tone="blue" title="Extractions call the Anthropic API (paid)">
      LLM mode
    </Badge>
  ) : (
    <Badge tone="gray" title="Extractions replay recorded model answers: no API key, no cost">
      Replay mode
    </Badge>
  );
}
