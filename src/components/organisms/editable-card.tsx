"use client";

import { createContext, useContext, useState } from "react";
import { Button } from "@/components/atoms/button";

/** Lets a form inside the card or row leave edit mode (after saving, or on Cancel). */
const EditModeContext = createContext<{ close: () => void } | null>(null);
export const useEditMode = () => useContext(EditModeContext);

function useEditing() {
  const [editing, setEditing] = useState(false);
  const editButton = !editing && (
    <Button type="button" variant="ghost" className="px-2 py-0.5 text-xs" onClick={() => setEditing(true)}>
      Edit
    </Button>
  );
  const wrap = (editor: React.ReactNode) => <EditModeContext.Provider value={{ close: () => setEditing(false) }}>{editor}</EditModeContext.Provider>;
  return { editing, editButton, wrap };
}

/**
 * A card with a view mode and an edit mode. The content of both is rendered by the
 * server and passed in; this component only switches between them.
 */
export function EditableCard({ header, badges, view, editor }: { header: React.ReactNode; badges?: React.ReactNode; view: React.ReactNode; editor: React.ReactNode }) {
  const { editing, editButton, wrap } = useEditing();
  return (
    <div className="space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">{header}</div>
        <div className="flex shrink-0 items-center gap-2">
          {badges}
          {editButton}
        </div>
      </div>
      {editing ? wrap(editor) : view}
    </div>
  );
}

/** The same, laid out as a row of a list: label | content | badges and Edit. */
export function EditableRow({ label, aside, view, editor }: { label: React.ReactNode; aside?: React.ReactNode; view: React.ReactNode; editor: React.ReactNode }) {
  const { editing, editButton, wrap } = useEditing();
  return (
    <div className={`px-4 py-3 ${editing ? "bg-surface-muted" : ""}`}>
      <div className="flex flex-col gap-1 sm:flex-row sm:gap-4">
        <div className="shrink-0 sm:w-36 sm:pt-0.5">{label}</div>
        <div className="min-w-0 flex-1">{editing ? wrap(editor) : view}</div>
        <div className="flex shrink-0 items-start gap-2">
          {aside}
          {editButton}
        </div>
      </div>
    </div>
  );
}
