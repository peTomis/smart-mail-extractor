/**
 * Email page. On wide screens it fills the window: the header stays on top and the
 * two columns scroll independently, so the fields on the right can be scrolled
 * while the message on the left stays in view for comparison. On narrow screens it
 * is a single column with normal scrolling.
 */
export function DetailLayout({ header, left, right }: { header: React.ReactNode; left: React.ReactNode; right: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-4 lg:h-full lg:min-h-0">
      <div className="shrink-0">{header}</div>
      <div className="grid grid-cols-1 gap-6 lg:min-h-0 lg:flex-1 lg:grid-cols-2">
        <div className="lg:min-h-0 lg:overflow-y-auto lg:pr-2">{left}</div>
        <div className="lg:min-h-0 lg:overflow-y-auto lg:pr-2">{right}</div>
      </div>
    </div>
  );
}
