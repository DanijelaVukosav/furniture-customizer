import { ConfiguratorPage, SiteHeader } from "@/features/configurator";

export default function Home() {
  return (
    <main className="min-h-dvh bg-paper">
      <SiteHeader />
      <ConfiguratorPage />
    </main>
  );
}
