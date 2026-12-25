import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAuthenticatedOwner } from "@/lib/auth/owner";
import { AppShell } from "@/components/app-shell";
import { DashboardClient } from "@/components/dashboard-client";

async function HomeContent() {
  const owner = await getAuthenticatedOwner();
  if (!owner) {
    redirect("/login");
  }

  return (
    <AppShell ownerEmail={owner.dbUser.email}>
      <DashboardClient />
    </AppShell>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg-app)]" />}>
      <HomeContent />
    </Suspense>
  );
}
