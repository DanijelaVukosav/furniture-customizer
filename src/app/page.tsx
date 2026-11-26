import { ConfiguratorPage, ShapeShelf, SiteHeader } from "@/features/configurator";

export default function Home() {
  // Three bands in a normally scrolling document: header, the studio, then the shelf.
  // Bands are separated by ground tone, not by cards.
  return (
    <main className="min-h-dvh bg-paper">
      <SiteHeader />
      <ConfiguratorPage />
      <ShapeShelf />
    </main>
  );
}
