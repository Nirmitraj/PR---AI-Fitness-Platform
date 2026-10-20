
import Link from "next/link";
import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import { SignUpButton } from "@clerk/nextjs";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Dumbbell,
  TrendingUp,
  Trophy,
} from "lucide-react";

async function HomeContent() {
  const { userId } = await auth();

  // Signed-in users go directly to their portfolio.
  if (userId) {
    const { redirect } = await import("next/navigation");
    redirect("/portfolio");
  }

  return (
    <main className="min-h-[calc(100vh-80px)] bg-[#0B0F0E] text-white">
      <section className="mx-auto max-w-7xl px-6 py-24">
        <div className="max-w-3xl">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-lime-400/30 bg-lime-400/10 px-4 py-2 text-sm text-lime-400">
            <Activity size={16} />
            Your fitness. Your portfolio.
          </div>

          <h1 className="text-5xl font-bold leading-tight tracking-tight md:text-7xl">
            Every rep.
            <br />
            Every record.
            <br />
            <span className="text-lime-400">
              Every PR.
            </span>
          </h1>

          <p className="mt-7 max-w-xl text-lg leading-relaxed text-gray-400">
            Track your workouts, visualize your progress,
            and build a personal fitness portfolio.
            PR turns every workout into measurable growth.
          </p>

          <div className="mt-9 flex flex-wrap gap-4">
            <SignUpButton mode="modal">
              <button className="flex items-center gap-2 rounded-xl bg-lime-400 px-6 py-4 font-semibold text-black hover:bg-lime-300">
                Get Started
                <ArrowRight size={18} />
              </button>
            </SignUpButton>
            <Link
              href="/exercises"
              className="flex items-center gap-2 rounded-xl border border-white/15 px-6 py-4 font-semibold hover:bg-white/5"
            >
              Explore Exercises
            </Link>
          </div>
        </div>

        <div className="mt-20 grid gap-5 md:grid-cols-3">
          {[
            {
              icon: BarChart3,
              title: "Fitness Analytics",
              description:
                "Beautiful interactive charts that reveal your strength and training progress.",
            },
            {
              icon: Dumbbell,
              title: "Workout Tracking",
              description:
                "Log exercises, sets, reps, and weights without losing focus on your workout.",
            },
            {
              icon: Trophy,
              title: "Personal Records",
              description:
                "Celebrate milestones and track how your performance evolves.",
            },
          ].map(({ icon: Icon, title, description }) => (
            <div
              key={title}
              className="rounded-2xl border border-white/10 bg-[#151B18] p-7"
            >
              <Icon size={27} className="mb-5 text-lime-400" />

              <h2 className="text-xl font-semibold">
                {title}
              </h2>

              <p className="mt-3 leading-relaxed text-gray-400">
                {description}
              </p>
            </div>
          ))}
        </div>

        <div className="mt-12 flex items-center gap-3 text-sm text-gray-500">
          <TrendingUp size={18} />
          Built for lifters who believe progress should be visible.
        </div>
      </section>
    </main>
  );
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#0B0F0E]" />
      }
    >
      <HomeContent />
    </Suspense>
  );
}
