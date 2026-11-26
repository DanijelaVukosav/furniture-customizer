import { T } from "./strings";

/**
 * A real page header rather than a title bar welded to the control panel -- part of what
 * made the thing read as a single-purpose utility.
 */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-paper/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[1180px] items-center justify-between px-5 lg:px-6">
        <a href="#dizajn" className="t-display text-[1.2rem] leading-none">
          {T.appTitle}
        </a>
        <nav className="flex items-center gap-5 text-[13px] text-muted">
          <a href="#oblici" className="transition-colors hover:text-ink">
            {T.nav.shapes}
          </a>
          <a href="#dizajn" className="transition-colors hover:text-ink">
            {T.nav.design}
          </a>
        </nav>
      </div>
    </header>
  );
}
