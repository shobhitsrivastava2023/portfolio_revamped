import { Suspense } from "react";
import Navbar from "./components/Navbar";
import Hero from "./components/Hero";
import CardsSection from "./components/CardsSection";
import BeyondCode from "./components/BeyondCode";
import ListeningDrinkingSection from "./components/ListeningDrinkingSection";
import ProofOfWorkSection from "./components/ProofOfWorkSection";
import Philosophy from "./components/Philosophy";
import MusicProduction from "./components/MusicProduction";
import Blogs from "./components/Blogs";
import Footer from "./components/Footer";
import { getContributions } from "./lib/github";
import { getLeetCodeStats } from "./lib/leetcode";
import DrawerSection from "./components/drawer/DrawerSection";
import { listPublicDrawerItems } from "./lib/drawer/db";
import { getDrinkStatus } from "./lib/drink";
import { getActivity } from "./lib/activity";

export default async function Home() {
  const [contributions, drawerItems, leetcode, drink] = await Promise.all([
    getContributions(),
    // The homepage shouldn't break if the database is unreachable; the section just hides.
    listPublicDrawerItems(3).catch(() => []),
    getLeetCodeStats(),
    // No drinks table or no database: fall back to the default drink.
    getDrinkStatus().catch(() => null),
  ]);

  const activity = await getActivity(contributions);

  return (
    <div className="flex min-h-screen flex-col items-center bg-[#FFE7D0] font-sans">
      <main className="flex w-full max-w-[562px] flex-col items-center px-4 min-[563px]:px-0">
        <Navbar />
        <Hero />
        <Suspense fallback={null}>
          <CardsSection leetcode={leetcode} />
        </Suspense>
        <ListeningDrinkingSection drink={drink} />
        <ProofOfWorkSection activity={activity} />
        <BeyondCode />
        <DrawerSection items={drawerItems} />
        <Philosophy />
        <MusicProduction />
        <Suspense fallback={null}>
          <Blogs />
        </Suspense>
        <Footer />
      </main>
    </div>
  );
}
