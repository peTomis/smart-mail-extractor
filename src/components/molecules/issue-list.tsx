/** Problems found by the checks. Errors mean the value is wrong; warnings mean it needs a look. */
export function IssueList({ issues }: { issues: readonly { severity: "error" | "warning"; message: string }[] }) {
  if (issues.length === 0) return null;
  return (
    <ul className="space-y-1 text-sm">
      {issues.map((issue, i) => (
        <li key={i} className={issue.severity === "error" ? "text-danger" : "text-warning"}>
          <span className="font-medium">{issue.severity === "error" ? "Error" : "Warning"}:</span> {issue.message}
        </li>
      ))}
    </ul>
  );
}
