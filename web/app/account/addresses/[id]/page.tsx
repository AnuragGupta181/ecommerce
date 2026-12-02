import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AddressForm } from "@/components/account/address-form";
import { safeNext } from "@/lib/auth/routes";
import { LOCATION_COOKIE, parseLocation } from "@/lib/location";
import { backend } from "@/lib/server/backend";
import type { Address, User } from "@/lib/types";

export const metadata: Metadata = { title: "Address" };

/** `/account/addresses/new` adds one; `/account/addresses/<id>` edits it. `?next=` says where to go after saving. */
async function AddressBody({ params, searchParams }: PageProps<"/account/addresses/[id]">) {
  const [{ id }, query, jar] = await Promise.all([params, searchParams, cookies()]);
  const next = safeNext(typeof query.next === "string" ? query.next : "/account/addresses");
  const [me, addresses] = await Promise.all([backend.get<User>("/auth/me"), backend.get<Address[]>("/addresses")]);
  const existing = id === "new" ? undefined : addresses.find((address) => address.id === id);
  if (id !== "new" && !existing) notFound();
  // A new address starts at the shopper's chosen delivery point; GPS can refine it.
  const point = parseLocation(jar.get(LOCATION_COOKIE)?.value);

  return (
    <>
      <h1 className="font-display text-xl font-bold text-ink">{existing ? "Edit address" : "Add an address"}</h1>
      <AddressForm existing={existing} next={next} defaults={{ name: me.name, phone: me.phone ?? "", lat: point?.lat ?? null, lng: point?.lng ?? null }} />
    </>
  );
}

export default function AddressPage(props: PageProps<"/account/addresses/[id]">) {
  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Suspense fallback={<div role="status" aria-busy="true" aria-label="Loading" className="h-96 animate-pulse rounded-xl bg-cream" />}>
        <AddressBody {...props} />
      </Suspense>
    </div>
  );
}
