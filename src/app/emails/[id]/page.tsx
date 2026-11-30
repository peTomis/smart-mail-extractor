import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ModeBadge } from "@/components/molecules/mode-badge";
import { EmailHeader } from "@/components/organisms/email-header";
import { DraftReplyCard } from "@/components/organisms/draft-reply-card";
import { EmailViewer } from "@/components/organisms/email-viewer";
import { ExtractButton } from "@/components/organisms/extract-button";
import { ExtractionFields, ExtractionOverview } from "@/components/organisms/extraction-panels";
import { AppShell } from "@/components/templates/app-shell";
import { inboxUrl, readInboxQuery } from "@/components/organisms/inbox-url";
import { DetailLayout } from "@/components/templates/detail-layout";
import { INTENTS } from "@/modules/extraction/extraction.schema";
import { getEmail } from "@/modules/email/email.repository";
import { getAppContext } from "@/workflows/app-context";
import { loadRecord } from "@/workflows/process-email";
import { correctAction, reextractAction } from "./actions";

export default function EmailPage(props: PageProps<"/emails/[id]">) {
  return (
    <Suspense
      fallback={
        <AppShell>
          <p className="text-sm text-fg-subtle">Loading…</p>
        </AppShell>
      }
    >
      <EmailDetail params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}

async function EmailDetail({
  params,
  searchParams,
}: {
  params: PageProps<"/emails/[id]">["params"];
  searchParams: PageProps<"/emails/[id]">["searchParams"];
}) {
  // The database driver is synchronous: without this, Next.js would read it once at build time.
  await connection();
  const { id } = await params;
  // The inbox passes its search, filters and page along, so "back" returns to the same view.
  const backToInbox = inboxUrl(readInboxQuery(await searchParams, INTENTS));
  const ctx = getAppContext();
  // Inside Suspense the response has already started, so an unknown id shows the
  // "not found" page with status 200 (a soft 404): acceptable for an internal tool.
  if (!getEmail(ctx.db, id)) notFound();
  const { email, latestMessage, quotedHistory, ingestionIssues, record, draft } = loadRecord(ctx.db, id);

  return (
    <AppShell aside={<ModeBadge mode={ctx.mode} />} fitScreen>
      <DetailLayout
        header={
          <EmailHeader
            email={email}
            status={record ? record.status : "not_extracted"}
            ingestionIssues={ingestionIssues}
            backHref={backToInbox}
            actions={<ExtractButton emailId={id} extracted={record !== null} mode={ctx.mode} action={reextractAction} />}
          />
        }
        left={
          <div className="space-y-6">
            <ExtractionOverview emailId={id} record={record} correctAction={correctAction} />
            <section className="space-y-3">
              <h2 className="text-xs font-medium tracking-wide text-fg-subtle uppercase">Draft reply</h2>
              <DraftReplyCard draft={draft} />
            </section>
            <EmailViewer latestMessage={latestMessage} quotedHistory={quotedHistory} />
          </div>
        }
        right={<ExtractionFields emailId={id} record={record} correctAction={correctAction} />}
      />
    </AppShell>
  );
}
