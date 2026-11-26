import { T } from "./strings";

/** A quiet wordmark. No navigation: there is one page and one thing to do on it. */
export function SiteHeader() {
  return (
    <header className="border-b border-line bg-paper">
      <div className="mx-auto flex h-14 max-w-[1180px] items-center px-5 lg:px-6">
        <span className="t-display text-[1.2rem] leading-none">{T.appTitle}</span>
      </div>
    </header>
  );
}
