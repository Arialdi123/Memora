import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getAuthenticatedOwner } from "@/lib/auth/owner";
import { AppShell } from "@/components/app-shell";
import { GalleryBrowser } from "@/components/gallery-browser";

async function FavoritesContent() {
  const owner = await getAuthenticatedOwner();
  if (!owner) {
    redirect("/login");
  }

  const defaultLayout = owner.dbUser.settings?.defaultLayout ?? "ORIGINAL";

  return (
    <AppShell ownerEmail={owner.dbUser.email}>
      <GalleryBrowser
        title="Favorites"
        subtitle="Your most cherished photos and videos"
        initialFilterFavorite={true}
        initialLayout={defaultLayout}
        showGrouping={false}
      />
    </AppShell>
  );
}

export default function FavoritesPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--bg-app)]" />}>
      <FavoritesContent />
    </Suspense>
  );
}
