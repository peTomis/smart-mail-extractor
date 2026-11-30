import Link from "next/link";
import { IssueList } from "@/components/molecules/issue-list";
import { RecordStatusBadge, type InboxStatus } from "@/components/molecules/record-status-badge";
import type { Email } from "@/modules/email/email.schema";
import { formatSentAt } from "./inbox-table";

/** Top of the email page: back link, the subject as title, who sent it and when, the record status, and actions. */
export function EmailHeader({
  email,
  status,
  ingestionIssues,
  backHref,
  actions,
}: {
  email: Email;
  status: InboxStatus;
  ingestionIssues: readonly { message: string }[];
  backHref: string;
  actions?: React.ReactNode;
}) {
  return (
    <header className="space-y-3 border-b border-line pb-4">
      <Link href={backHref} className="inline-block text-sm text-fg-muted hover:underline">
        ← Inbox
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-fg">{email.subject}</h1>
          <p className="text-sm text-fg-muted">
            <span className="font-medium text-fg">{email.from_name}</span> &lt;{email.from_email}&gt;
          </p>
          <p className="flex flex-wrap items-center gap-2 text-xs text-fg-subtle">
            <RecordStatusBadge status={status} />
            <span>{formatSentAt(email.sent_at)}</span>
            <span>·</span>
            <span>{email.id}</span>
            {email.format === "html" && (
              <>
                <span>·</span>
                <span>converted from HTML</span>
              </>
            )}
          </p>
        </div>
        {actions && <div className="shrink-0">{actions}</div>}
      </div>
      <IssueList issues={ingestionIssues.map((i) => ({ severity: "warning" as const, message: i.message }))} />
    </header>
  );
}
