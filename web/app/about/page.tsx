import { Coins, Mail, Phone, Repeat, Store, Truck, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { PageLineArt } from "@/components/decor/line-art";
import { COMPANY } from "@/lib/company";
import { backend } from "@/lib/server/backend";
import type { StoreSettings } from "@/lib/types";

export const metadata: Metadata = {
  title: "About GroLo",
  description: "GroLo India brings the shops around you into one place: clear prices, delivery or pickup, daily essentials and coins.",
  alternates: { canonical: "/about" },
};

// Same copy as the app's About screen (mobile/src/app/about.tsx).
const FEATURES: { icon: LucideIcon; title: string; body: string }[] = [
  { icon: Store, title: "Shops near you", body: "Groceries, medicines and daily needs from local stores, in one basket." },
  { icon: Truck, title: "Delivery or pickup", body: "The shop delivers to your door, or you pick up the order yourself." },
  { icon: Repeat, title: "Daily essentials", body: "Subscribe to milk, curd and bread and get them every morning." },
  { icon: Coins, title: "GroLo coins", body: "Earn coins on delivered orders and use them on your next one." },
];

const COMPANY_ROWS = [
  ["Company", COMPANY.legalName],
  ["Address", COMPANY.address],
  ["GSTIN", COMPANY.gstin],
  ["LLPIN", COMPANY.llpin],
] as const;

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`about-${title}`} className="rounded-xl border border-line bg-surface p-4 sm:p-5">
      <h2 id={`about-${title}`} className="font-display text-lg font-bold text-ink">
        {title}
      </h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

/** Contact details come from the store settings; without the API the company email still shows. */
async function Contact() {
  const settings = await backend.get<StoreSettings>("/settings").catch(() => null);
  const phone = settings?.supportPhone;
  const email = settings?.supportEmail || COMPANY.supportEmail;
  const row = "flex min-h-11 items-center gap-3 rounded-lg font-semibold text-awning-deep hover:underline";
  return (
    <Card title="Contact us">
      <ul className="space-y-1">
        {phone && (
          <li>
            <a href={`tel:${phone}`} className={row}>
              <Phone aria-hidden className="size-5 text-awning" /> {phone}
            </a>
          </li>
        )}
        {[email, COMPANY.email].map((address) => (
          <li key={address}>
            <a href={`mailto:${address}`} className={row}>
              <Mail aria-hidden className="size-5 text-awning" /> {address}
            </a>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default function AboutPage() {
  return (
    <div className="relative isolate mx-auto max-w-2xl space-y-4">
      <PageLineArt />
      <header className="flex flex-col items-center gap-2 py-2 text-center">
        <Logo className="h-16 w-auto" title="GroLo India" />
        <h1 className="font-display text-2xl font-bold text-ink">Your neighbourhood store</h1>
        <p className="text-ink-soft">
          GroLo brings the shops around you into one app. Browse what they stock, see clear prices and order in a minute, from the stores you
          already trust.
        </p>
      </header>

      <Card title="What you can do">
        <ul className="space-y-3">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <li key={title} className="flex gap-3">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-cream">
                <Icon aria-hidden className="size-5 text-awning" />
              </span>
              <span>
                <span className="block font-semibold text-ink">{title}</span>
                <span className="block text-sm text-ink-soft">{body}</span>
              </span>
            </li>
          ))}
        </ul>
      </Card>

      <Suspense fallback={null}>
        <Contact />
      </Suspense>

      <Card title="Company details">
        <dl className="space-y-3 text-sm">
          {COMPANY_ROWS.map(([label, value]) => (
            <div key={label}>
              <dt className="text-ink-soft">{label}</dt>
              <dd className="font-semibold text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      </Card>

      {/* The only Icons8 credit on the site; their free licence asks for a visible link (docs/CREDITS.md). */}
      <Card title="Credits">
        <p className="text-sm text-ink-soft">
          Illustrations and icons by{" "}
          <a href="https://icons8.com" target="_blank" rel="noopener noreferrer" className="inline-flex min-h-6 items-center font-semibold text-awning-deep underline underline-offset-2">
            Icons8
          </a>
        </p>
      </Card>

      <p className="pb-2 text-center text-sm text-ink-soft">GroLo India</p>
    </div>
  );
}
