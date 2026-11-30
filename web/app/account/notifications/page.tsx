import type { Metadata } from "next";
import { Suspense } from "react";
import { NotificationList } from "@/components/account/account-lists";

export const metadata: Metadata = { title: "Notifications" };

export default function Page() {
  return (
    <div className="space-y-4">
      <h1 className="font-display text-3xl font-bold">Notifications</h1>
      <Suspense>
        <NotificationList />
      </Suspense>
    </div>
  );
}
