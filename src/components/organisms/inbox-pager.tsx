"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { inboxUrl, PAGE_SIZES, type InboxQuery } from "./inbox-url";

/** "Rows per page" selector, shown in the bar above the table. Changing it goes back to page 1. */
export function PageSizeSelect({ current }: { current: InboxQuery }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <label className="flex items-center gap-2 text-sm text-fg-muted">
      Rows per page
      <select
        value={current.size}
        disabled={pending}
        onChange={(e) => startTransition(() => router.replace(inboxUrl({ ...current, size: Number(e.target.value), page: 1 }), { scroll: false }))}
        className="rounded-md border border-line-strong bg-surface px-2 py-1 text-fg"
      >
        {PAGE_SIZES.map((size) => (
          <option key={size} value={size}>
            {size}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Previous / next, with the position in the list. Plain links: they also work in a new tab. */
export function Pager({ current, pages, from, to, total }: { current: InboxQuery; pages: number; from: number; to: number; total: number }) {
  const link = (page: number, label: string, enabled: boolean) =>
    enabled ? (
      <Link href={inboxUrl({ ...current, page })} scroll={false} className="rounded-md px-2 py-1 text-fg ring-1 ring-line-strong ring-inset hover:bg-hover">
        {label}
      </Link>
    ) : (
      <span className="rounded-md px-2 py-1 text-fg-subtle opacity-50 ring-1 ring-line ring-inset">{label}</span>
    );
  return (
    <div className="flex items-center justify-between gap-2 text-sm text-fg-muted">
      <span>{total === 0 ? "No emails" : `${from}–${to} of ${total}`}</span>
      <span className="flex items-center gap-2">
        {link(current.page - 1, "← Previous", current.page > 1)}
        <span>
          Page {current.page} of {pages}
        </span>
        {link(current.page + 1, "Next →", current.page < pages)}
      </span>
    </div>
  );
}
