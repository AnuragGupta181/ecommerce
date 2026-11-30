"use client";

import { Copy, Smartphone } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { formatINR } from "@/lib/format";
import { upiLink } from "@/lib/upi";

/**
 * Pay a shop by UPI from a browser. A computer can't open UPI apps, so the QR is the main path
 * (scan with any UPI app); on a phone the "Open UPI app" link does the same as the app's button.
 * The QR is drawn here: payment details never go to a third-party QR service.
 */
export function UpiPay({
  upiId,
  payee,
  amount,
  note,
  onPaid,
  paying,
}: {
  upiId: string;
  payee: string;
  amount: number;
  note: string;
  onPaid: () => void;
  paying: boolean;
}) {
  const link = upiLink({ upiId, payee, amount, note });
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    QRCode.toDataURL(link, { margin: 1, width: 240, color: { dark: "#2f3a3a", light: "#fffaf1" } })
      .then((url) => live && setQr(url))
      .catch(() => live && setQr(null));
    return () => {
      live = false;
    };
  }, [link]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(upiId);
      toast.success("UPI ID copied");
    } catch {
      toast.error("Couldn't copy. Select the UPI ID and copy it.");
    }
  };

  return (
    <div className="grid gap-4 sm:grid-cols-[auto_1fr] sm:items-center">
      <div className="mx-auto rounded-2xl border-[0.1875rem] border-wood-dark bg-surface p-2">
        {qr ? (
          // A data: URL rendered here; next/image adds nothing for it.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={qr} alt={`UPI QR code to pay ${formatINR(amount)} to ${payee}`} width={200} height={200} className="size-[12.5rem]" />
        ) : (
          <div aria-hidden className="size-[12.5rem] animate-pulse rounded-xl bg-cream" />
        )}
      </div>
      <div className="space-y-3">
        <p>
          Scan with any UPI app to pay <strong className="font-display text-lg">{formatINR(amount)}</strong> to {payee}.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <code className="rounded-lg bg-chalk px-2 py-1 font-semibold text-on-chalk">{upiId}</code>
          <button type="button" onClick={copy} className="flex min-h-11 items-center gap-1 rounded-xl px-3 font-semibold text-ink-soft hover:bg-cream">
            <Copy aria-hidden className="size-4" /> Copy UPI ID
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={link} className="flex min-h-11 items-center gap-2 rounded-xl border-2 border-wood-dark px-4 font-semibold text-wood-dark hover:bg-cream">
            <Smartphone aria-hidden className="size-4" /> Open UPI app
          </a>
          <button
            type="button"
            onClick={onPaid}
            disabled={paying}
            aria-busy={paying}
            className="min-h-11 rounded-xl bg-awning-deep px-4 font-semibold text-awning-ink hover:bg-awning disabled:opacity-60"
          >
            {paying ? "Telling the shop…" : "I have paid"}
          </button>
        </div>
        <p className="text-sm text-muted">On a phone, &ldquo;Open UPI app&rdquo; fills everything in. Tap &ldquo;I have paid&rdquo; once the money has gone.</p>
      </div>
    </div>
  );
}
