import Link from "next/link";
import { RecordStatusBadge, type InboxStatus } from "@/components/molecules/record-status-badge";

export type InboxRow = {
  id: string;
  fromName: string;
  fromEmail: string;
  subject: string;
  sentAt: string;
  status: InboxStatus;
  primaryIntent: string | null;
  summary: string | null;
};

/** "2026-03-14T09:12:00+01:00" → "2026-03-14 09:12", as written in the email (no time zone conversion). */
export const formatSentAt = (iso: string) => iso.slice(0, 16).replace("T", " ");

/**
 * The whole row opens the email: the subject link is stretched over the row with an
 * invisible layer (after:absolute inset-0 on a relative row). It stays a real link,
 * so keyboard navigation, middle-click and "open in new tab" keep working.
 */
export function InboxTable({ rows, linkQuery = "" }: { rows: readonly InboxRow[]; /** Appended to each email link, e.g. "?q=refund&page=2". */ linkQuery?: string }) {
  if (rows.length === 0) return <p className="py-8 text-center text-sm text-fg-subtle">No email matches these filters.</p>;
  return (
    <table className="w-full table-fixed text-left text-sm">
      <thead className="border-b border-line text-xs text-fg-subtle uppercase">
        <tr>
          <th className="w-20 py-2 pr-3 font-medium">ID</th>
          <th className="w-48 py-2 pr-3 font-medium">From</th>
          <th className="py-2 pr-3 font-medium">Subject</th>
          <th className="w-40 py-2 pr-3 font-medium">Intent</th>
          <th className="w-36 py-2 pr-3 font-medium">Sent</th>
          <th className="w-36 py-2 font-medium">Status</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {rows.map((row) => (
          <tr key={row.id} className="relative cursor-pointer hover:bg-hover">
            <td className="py-2 pr-3 font-mono text-xs text-fg-subtle">{row.id}</td>
            <td className="truncate py-2 pr-3" title={row.fromEmail}>
              {row.fromName}
            </td>
            <td className="py-2 pr-3">
              <Link href={`/emails/${row.id}${linkQuery}`} className="block truncate font-medium text-fg after:absolute after:inset-0 after:content-['']">
                {row.subject}
              </Link>
              {row.summary && <span className="block truncate text-xs text-fg-subtle">{row.summary}</span>}
            </td>
            <td className="truncate py-2 pr-3 text-fg-muted">{row.primaryIntent ?? "—"}</td>
            <td className="py-2 pr-3 text-fg-subtle">{formatSentAt(row.sentAt)}</td>
            <td className="py-2">
              <RecordStatusBadge status={row.status} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
