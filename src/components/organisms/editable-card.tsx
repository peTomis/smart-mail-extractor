"use client";

import { createContext, useContext, useState } from "react";
import { Button } from "@/components/atoms/button";

/** Lets a form inside the card leave edit mode (after saving, or on Cancel). */
const EditModeContext = createContext<{ close: () => void } | null>(null);
export const useEditMode = () => useContext(EditModeContext);

/**
 * A card with a view mode and an edit mode. The content of both is rendered by the
 * server and passed in; this component only switches between them.
 */
export function EditableCard({
  header,
  badges,
  view,
  editor,
}: {
  header: React.ReactNode;
  badges?: React.ReactNode;
  view: React.ReactNode;
  editor: React.ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  return (
    <section className={`space-y-2 rounded-md border bg-surface p-3 ${editing ? "border-fg-subtle" : "border-line"}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">{header}</div>
        <div className="flex shrink-0 items-center gap-2">
          {badges}
          {!editing && (
            <Button type="button" variant="secondary" className="px-2 py-0.5 text-xs" onClick={() => setEditing(true)}>
              Edit
            </Button>
          )}
        </div>
      </div>
      {editing ? <EditModeContext.Provider value={{ close: () => setEditing(false) }}>{editor}</EditModeContext.Provider> : view}
    </section>
  );
}
