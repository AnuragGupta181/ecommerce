import type { Metadata } from "next";
import Link from "next/link";
import { PageLineArt } from "@/components/decor/line-art";
import { COMPANY } from "@/lib/company";

export const metadata: Metadata = {
  title: "Returns and refunds",
  description: "How to return something you ordered on GroLo: what can go back, how much time you have, and how you get a new item or your money back.",
  alternates: { canonical: "/returns" },
};

// Same copy as the app's screen (mobile/src/app/returns.tsx). Rules: docs/adr/0016-return-policy-by-category.md.
const SECTIONS: { title: string; lines: string[] }[] = [
  {
    title: "What you can return",
    lines: [
      "An item that arrived damaged, expired or wrong can always be returned in time, whatever its rule says.",
      "Changing your mind depends on the item. Each product page and the checkout show its rule: no returns, exchange only, or exchange or money back.",
      "The rule shown when you ordered is the one that counts for that order.",
    ],
  },
  {
    title: "How much time you have",
    lines: ["The product page shows the time. It starts when you get the order: usually 24 hours for food and 2 days for everything else.", "After you ask, you have 2 days to bring the item to the shop. If you do not come, the return closes by itself."],
  },
  {
    title: "How to return",
    lines: [
      "Open the order, choose Return items, pick what is wrong and add a photo of a damaged or wrong item.",
      "Bring the item to the shop that sold it and show the 6-digit code from your order. Nobody collects returns from your home.",
      "Bring it unused, with its tags and packing, unless it came damaged.",
    ],
  },
  {
    title: "A new item or your money back",
    lines: [
      "The shop checks the item in front of you. Then it gives you a new one, or your money back in cash or by UPI, right there.",
      "You get back what you paid for the item, after your coupon and coins. Coins and membership money go back to where they came from.",
      "The delivery fee is given back only when you return the whole order.",
    ],
  },
  {
    title: "If the shop refuses",
    lines: ["The shop can refuse if the item is fine, used, or not what it sold. You keep the item and no money is paid. This decision is final, and the same item cannot be returned again."],
  },
];

export default function ReturnsPage() {
  return (
    <div className="relative isolate mx-auto max-w-2xl space-y-4">
      <PageLineArt />
      <header className="py-2">
        <h1 className="font-display text-2xl font-bold text-ink">Returns and refunds</h1>
      </header>
      {SECTIONS.map(({ title, lines }) => (
        <section key={title} aria-label={title} className="rounded-xl border border-line bg-surface p-4 sm:p-5">
          <h2 className="font-display text-lg font-bold text-ink">{title}</h2>
          <ul className="mt-2 list-disc space-y-2 pl-5 text-ink-soft">
            {lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </section>
      ))}
      <p className="text-ink-soft">
        See your orders under{" "}
        <Link href="/orders" className="inline-flex min-h-6 items-center font-semibold text-awning-deep underline underline-offset-2">
          Your orders
        </Link>
        . Questions:{" "}
        <a href={`mailto:${COMPANY.supportEmail}`} className="inline-flex min-h-6 items-center font-semibold text-awning-deep underline underline-offset-2">
          {COMPANY.supportEmail}
        </a>
      </p>
    </div>
  );
}
