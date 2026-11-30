import { connection } from "next/server";
import { Suspense } from "react";
import { ModeBadge } from "@/components/molecules/mode-badge";
import { RECORD_STATUS_LABELS } from "@/components/molecules/record-status-badge";
import { InboxFilters } from "@/components/organisms/inbox-filters";
import { PageSizeSelect, Pager } from "@/components/organisms/inbox-pager";
import { InboxTable } from "@/components/organisms/inbox-table";
import { inboxUrl, readInboxQuery, type InboxQuery } from "@/components/organisms/inbox-url";
import { AppShell } from "@/components/templates/app-shell";
import { INTENTS, type Intent } from "@/modules/extraction/extraction.schema";
import { getAppContext } from "@/workflows/app-context";
import { filterInbox, loadInbox, paginate, type InboxStatus } from "@/workflows/inbox";

const STATUSES: readonly InboxStatus[] = ["ready", "needs_review", "incomplete", "failed", "not_extracted"];

export default function InboxPage(props: PageProps<"/">) {
  return (
    <Suspense
      fallback={
        <AppShell>
          <p className="text-sm text-fg-subtle">Loading the inbox…</p>
        </AppShell>
      }
    >
      <Inbox searchParams={props.searchParams} />
    </Suspense>
  );
}

async function Inbox({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  // The database driver is synchronous: without this, Next.js would read it once at build time.
  await connection();
  const requested = readInboxQuery(await searchParams, INTENTS);
  const { query, statuses, size } = requested;
  const intents = requested.intents as Intent[];

  const ctx = getAppContext();
  const all = await loadInbox(ctx);
  const matching = filterInbox(all, { query, statuses: statuses as InboxStatus[], intents });
  const page = paginate(matching, requested.page, size);
  const current: InboxQuery = { ...requested, page: page.page };
  // Each email link carries the inbox state, so "back to inbox" returns to this exact view.
  const backQuery = inboxUrl(current).slice(1);

  return (
    <AppShell aside={<ModeBadge mode={ctx.mode} />}>
      <div className="space-y-4">
        {/* Search and filters on the left, rows per page on the right, above the table. */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <InboxFilters
              initial={{ query, statuses, intents }}
              pageSize={size}
              statusOptions={STATUSES.map((s) => ({ value: s, label: RECORD_STATUS_LABELS[s] }))}
              intentOptions={INTENTS.map((i) => ({ value: i, label: i }))}
              matching={matching.length}
              total={all.length}
            />
          </div>
          <PageSizeSelect current={current} />
        </div>
        <div className="space-y-3 rounded-md border border-line bg-surface p-3">
          <InboxTable rows={page.rows} linkQuery={backQuery} />
          <Pager current={current} pages={page.pages} from={page.from} to={page.to} total={page.total} />
        </div>
      </div>
    </AppShell>
  );
}
