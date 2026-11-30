/** Problems found by the checks. Errors mean the value is wrong; warnings mean it needs a look. */
export function IssueList({ issues }: { issues: readonly { severity: "error" | "warning"; message: string }[] }) {
  if (issues.length === 0) return null;
  return (
    <ul className="space-y-0.5 text-xs">
      {issues.map((issue, i) => (
        <li key={i} className={issue.severity === "error" ? "text-danger" : "text-warning"}>
          {issue.severity === "error" ? "✕ " : "! "}
          {issue.message}
        </li>
      ))}
    </ul>
  );
}
