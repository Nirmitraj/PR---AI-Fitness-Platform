
import { Suspense } from "react";
import { auth } from "@clerk/nextjs/server";
import ExerciseAnalyticsDashboard from "@/components/ExerciseAnalyticsDashboard";

type Props = {
  params: Promise<{ id: string }>;
};

async function AuthenticatedExerciseAnalytics({
  params,
}: Props) {
  const { userId, redirectToSignIn } = await auth();

  if (!userId) {
    return redirectToSignIn();
  }

  const { id } = await params;

  return (
    <ExerciseAnalyticsDashboard exerciseId={id} />
  );
}

export default function ExerciseAnalyticsPage({
  params,
}: Props) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#0B0F0E] text-gray-400">
          Loading your exercise portfolio...
        </main>
      }
    >
      <AuthenticatedExerciseAnalytics params={params} />
    </Suspense>
  );
}
