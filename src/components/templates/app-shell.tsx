import Link from "next/link";

/**
 * Page frame: header with the app name, and an optional slot on the right (e.g. the
 * run mode). `fitScreen`: on wide screens the page is exactly the window's height and
 * the content manages its own scrolling (used by the email page).
 */
export function AppShell({ aside, fitScreen = false, children }: { aside?: React.ReactNode; fitScreen?: boolean; children: React.ReactNode }) {
  return (
    <div className={`flex min-h-full flex-col bg-surface-muted ${fitScreen ? "lg:h-dvh lg:overflow-hidden" : ""}`}>
      <header className="shrink-0 border-b border-line bg-surface">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
          <Link href="/" className="text-sm font-semibold text-fg">
            Smart Mail Extractor
          </Link>
          {aside}
        </div>
      </header>
      <main className={`mx-auto w-full max-w-7xl px-4 py-6 ${fitScreen ? "lg:min-h-0 lg:flex-1 lg:pb-4" : ""}`}>{children}</main>
    </div>
  );
}
