import type { Metadata } from "next";
import { Suspense } from "react";
import { ProfileForms } from "@/components/account/profile-forms";

export const metadata: Metadata = { title: "Profile" };

export default function Page() {
  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl font-bold">Profile</h1>
      <Suspense>
        <ProfileForms />
      </Suspense>
    </div>
  );
}
