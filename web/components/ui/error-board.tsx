import Link from "next/link";

/** A calm card that says something went wrong and what to do about it. */
export function ErrorBoard({ title, message, action = { href: "/", label: "Back to the market" } }: { title: string; message: string; action?: { href: string; label: string } | null }) {
  return (
    <div role="alert" className="rounded-xl border border-line bg-surface px-5 py-8 text-center text-ink sm:px-8">
      <p className="font-display text-lg font-bold">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-ink-soft">{message}</p>
      {action && (
        <Link href={action.href} className="mt-4 inline-grid min-h-11 place-items-center rounded-xl bg-awning px-5 font-semibold text-awning-ink hover:bg-awning-deep">
          {action.label}
        </Link>
      )}
    </div>
  );
}
