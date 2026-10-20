
import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";

import PortfolioDashboard from "@/components/PortfolioDashboard";

async function AuthenticatedPortfolio() {
  const { userId, redirectToSignIn } = await auth();

  if (!userId) {
    return redirectToSignIn();
  }

  return <PortfolioDashboard />;
}

function PortfolioLoading() {
  return (
    <main className="min-h-screen bg-[#0B0F0E] text-white">
      <div className="mx-auto max-w-7xl px-6 py-10">
        <div className="mb-8 h-8 w-64 animate-pulse rounded-lg bg-white/10" />

        <div className="grid gap-5 md:grid-cols-4">
          {[1, 2, 3, 4].map((item) => (
            <div
              key={item}
              className="h-32 animate-pulse rounded-2xl bg-[#151B18]"
            />
          ))}
        </div>

        <div className="mt-6 h-80 animate-pulse rounded-2xl bg-[#151B18]" />
      </div>
    </main>
  );
}

export default function PortfolioPage() {
  return (
    <Suspense fallback={<PortfolioLoading />}>
      <AuthenticatedPortfolio />
    </Suspense>
  );
}
