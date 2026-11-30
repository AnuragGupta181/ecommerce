import Link from "next/link";

/** A chalkboard that says something went wrong and what to do about it. */
export function ErrorBoard({ title, message, action = { href: "/", label: "Back to the market" } }: { title: string; message: string; action?: { href: string; label: string } | null }) {
  return (
    <div role="alert" className="rounded-2xl border-[0.1875rem] border-wood-dark bg-chalk px-5 py-8 text-center text-on-chalk sm:px-8">
      <p className="font-display text-2xl font-bold">{title}</p>
      <p className="mx-auto mt-2 max-w-md">{message}</p>
      {action && (
        <Link href={action.href} className="mt-5 inline-grid min-h-11 place-items-center rounded-xl bg-cream-strong px-5 font-semibold text-wood-dark hover:bg-surface">
          {action.label}
        </Link>
      )}
    </div>
  );
}
