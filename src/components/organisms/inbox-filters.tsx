"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Input } from "@/components/atoms/input";
import { inboxUrl } from "./inbox-url";

type Option = { value: string; label: string };
type Filters = { query: string; statuses: string[]; intents: string[] };

/** A dropdown of checkboxes; what is selected is shown as removable chips next to it. */
function MultiSelect({ label, options, selected, onChange }: { label: string; options: readonly Option[]; selected: readonly string[]; onChange: (next: string[]) => void }) {
  const toggle = (value: string) => onChange(selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value]);
  return (
    <details className="relative">
      <summary className="cursor-pointer list-none rounded-md border border-line-strong bg-surface px-2 py-1 text-fg select-none">
        {label} ▾
      </summary>
      <div className="absolute z-10 mt-1 max-h-80 w-56 overflow-y-auto rounded-md border border-line bg-surface p-2 shadow-lg">
        {options.map((o) => (
          <label key={o.value} className="flex cursor-pointer items-center gap-2 rounded px-1 py-0.5 text-fg hover:bg-hover">
            <input type="checkbox" checked={selected.includes(o.value)} onChange={() => toggle(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
    </details>
  );
}

function Chip({ children, onRemove }: { children: React.ReactNode; onRemove: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-hover px-2 py-0.5 text-xs text-fg ring-1 ring-line-strong ring-inset">
      {children}
      <button type="button" onClick={onRemove} className="text-fg-subtle hover:text-fg" aria-label={`Remove ${children}`}>
        ×
      </button>
    </span>
  );
}

/**
 * Search and filters of the inbox. Every change updates the URL at once (the search
 * after a short pause in typing); the server then renders the matching emails. While
 * it does, the current list stays on screen and "Updating…" is shown.
 */
export function InboxFilters({
  initial,
  pageSize,
  statusOptions,
  intentOptions,
  matching,
  total,
}: {
  initial: Filters;
  /** Kept when filters change; the page goes back to 1. */
  pageSize: number;
  statusOptions: readonly Option[];
  intentOptions: readonly Option[];
  matching: number;
  total: number;
}) {
  const router = useRouter();
  const toUrl = (f: Filters) => inboxUrl({ ...f, page: 1, size: pageSize });
  const [pending, startTransition] = useTransition();
  const [filters, setFilters] = useState<Filters>(initial);

  const apply = (next: Filters) => {
    setFilters(next);
    startTransition(() => router.replace(toUrl(next), { scroll: false }));
  };

  // The search waits until typing pauses, so the list does not reload on every letter.
  const typed = useRef(false);
  useEffect(() => {
    if (!typed.current) return;
    const timer = setTimeout(() => startTransition(() => router.replace(toUrl(filters), { scroll: false })), 300);
    return () => clearTimeout(timer);
  }, [filters.query]); // eslint-disable-line react-hooks/exhaustive-deps -- only the text triggers the delayed search

  const labelOf = (options: readonly Option[], value: string) => options.find((o) => o.value === value)?.label ?? value;
  const anyFilter = filters.query !== "" || filters.statuses.length > 0 || filters.intents.length > 0;

  return (
    <div className="space-y-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="search"
          value={filters.query}
          onChange={(e) => {
            typed.current = true;
            setFilters({ ...filters, query: e.target.value });
          }}
          placeholder="Search ID, sender, subject, text…"
          aria-label="Search"
          className="w-72"
        />
        <MultiSelect label="Status" options={statusOptions} selected={filters.statuses} onChange={(statuses) => apply({ ...filters, statuses })} />
        <MultiSelect label="Intent" options={intentOptions} selected={filters.intents} onChange={(intents) => apply({ ...filters, intents })} />
        <span className="text-fg-subtle">
          {pending ? "Updating…" : `${matching} of ${total} emails`}
        </span>
      </div>
      {anyFilter && (
        <div className="flex flex-wrap items-center gap-2">
          {filters.statuses.map((s) => (
            <Chip key={`s-${s}`} onRemove={() => apply({ ...filters, statuses: filters.statuses.filter((v) => v !== s) })}>
              {labelOf(statusOptions, s)}
            </Chip>
          ))}
          {filters.intents.map((i) => (
            <Chip key={`i-${i}`} onRemove={() => apply({ ...filters, intents: filters.intents.filter((v) => v !== i) })}>
              {labelOf(intentOptions, i)}
            </Chip>
          ))}
          <button type="button" onClick={() => apply({ query: "", statuses: [], intents: [] })} className="text-xs text-fg-muted hover:underline">
            Clear all
          </button>
        </div>
      )}
    </div>
  );
}
