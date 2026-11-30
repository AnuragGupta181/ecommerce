"use client";

import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { findCustomer, type PosCustomer } from "@/app/vendor/(portal)/pos/actions";
import { TagBadges } from "@/components/customers/customer-tags";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { formatINR, paiseToRupees, rupeesToPaise } from "@/lib/format";
import { upiLink } from "@/lib/pos-bag";

export type PaymentChoice = {
  payments: { mode: "CASH" | "UPI" | "COINS" | "MEMBERSHIP"; amount: number }[];
  cashTendered?: number;
  customerName: string;
  customerPhone: string;
};

type Mode = "CASH" | "UPI" | "SPLIT";

/** Draws the shop's UPI QR for the exact amount; works without a network. */
export function UpiQr({ link }: { link: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void QRCode.toDataURL(link, { margin: 1, width: 220 }).then((url) => live && setSrc(url));
    return () => {
      live = false;
    };
  }, [link]);
  // eslint-disable-next-line @next/next/no-img-element -- a data: URL, nothing for next/image to optimise
  return src ? <img src={src} alt="UPI QR code" width={220} height={220} className="rounded-control border border-line" /> : <div className="size-[220px] animate-pulse rounded-control bg-canvas" />;
}

export function PaymentDialog({
  open,
  total,
  upiId,
  shopName,
  billRef,
  customer,
  pending,
  offline = false,
  onClose,
  onPay,
}: {
  open: boolean;
  total: number;
  upiId: string | null;
  shopName: string;
  billRef: string;
  customer: { name: string; phone: string };
  pending: boolean;
  /** No internet: coins cannot be checked, so they are hidden. */
  offline?: boolean;
  onClose: () => void;
  onPay: (choice: PaymentChoice) => void;
}) {
  const [mode, setMode] = useState<Mode>("CASH");
  const [tendered, setTendered] = useState("");
  const [upiPart, setUpiPart] = useState("");
  const [name, setName] = useState(customer.name);
  const [phone, setPhone] = useState(customer.phone);
  const [account, setAccount] = useState<PosCustomer | null>(null);
  const [coins, setCoins] = useState("");
  const [member, setMember] = useState("");
  const [looking, setLooking] = useState(false);

  // Coins pay first (whole rupees), then the shop membership; cash and UPI cover what is left.
  const coinsUsed = account?.registered ? Math.min(Number(coins) || 0, account.redeemable) : 0;
  const coinPaise = coinsUsed * 100;
  const memberMax = account?.membership ? Math.min(account.membership.available, total - coinPaise) : 0;
  const memberPaise = Math.min(rupeesToPaise(member || "0"), memberMax);
  const due = total - coinPaise - memberPaise;

  async function lookUp() {
    if (phone.replace(/\D/g, "").length < 10) return;
    setLooking(true);
    const result = await findCustomer(phone, total);
    setLooking(false);
    if (!result.ok) return;
    setAccount(result.data);
    setCoins(result.data.registered && result.data.redeemable > 0 ? String(result.data.redeemable) : "");
    setMember("");
    if (result.data.name && !name) setName(result.data.name);
  }

  const upiAmount = mode === "UPI" ? due : mode === "SPLIT" ? Math.min(rupeesToPaise(upiPart || "0"), due) : 0;
  const cashAmount = due - upiAmount;
  const tenderedPaise = tendered.trim() ? rupeesToPaise(tendered) : cashAmount;
  const change = tenderedPaise - cashAmount;
  const valid = due === 0 || (mode !== "SPLIT" || (upiAmount > 0 && cashAmount > 0)) && change >= 0;

  function pay() {
    const payments = [
      ...(coinPaise > 0 ? [{ mode: "COINS" as const, amount: coinPaise }] : []),
      ...(memberPaise > 0 ? [{ mode: "MEMBERSHIP" as const, amount: memberPaise }] : []),
      ...(upiAmount > 0 ? [{ mode: "UPI" as const, amount: upiAmount }] : []),
      ...(cashAmount > 0 ? [{ mode: "CASH" as const, amount: cashAmount }] : []),
    ];
    onPay({ payments, cashTendered: cashAmount > 0 ? tenderedPaise : undefined, customerName: name.trim(), customerPhone: phone.trim() });
  }

  const quick = [cashAmount, Math.ceil(cashAmount / 10_000) * 10_000, Math.ceil(cashAmount / 50_000) * 50_000, Math.ceil(cashAmount / 200_000) * 200_000].filter((value, index, all) => value > 0 && all.indexOf(value) === index);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Take payment · ${formatINR(total)}${due < total ? ` (${formatINR(due)} to pay)` : ""}`}
      wide
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Back to bag
          </Button>
          <Button pending={pending} disabled={!valid} onClick={pay}>
            {mode === "CASH" ? "Cash received · Print" : mode === "UPI" ? "UPI received · Print" : "Both received · Print"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="grid grid-cols-3 gap-2" role="tablist" aria-label="Payment">
          {(["CASH", "UPI", "SPLIT"] as const).map((choice) => (
            <button
              key={choice}
              type="button"
              role="tab"
              aria-selected={mode === choice}
              onClick={() => setMode(choice)}
              className={`h-12 rounded-control border font-semibold ${mode === choice ? "border-brand-600 bg-brand-500 text-ink-900" : "border-line bg-surface hover:bg-brand-50"}`}
            >
              {choice === "CASH" ? "Cash" : choice === "UPI" ? "UPI" : "Cash + UPI"}
            </button>
          ))}
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="flex flex-col gap-4">
            {mode === "SPLIT" ? (
              <Field label="UPI part (₹)" htmlFor="pay-upi" hint={`Cash part ${formatINR(cashAmount)}`}>
                <Input id="pay-upi" inputMode="decimal" autoFocus value={upiPart} onChange={(event) => setUpiPart(event.target.value)} />
              </Field>
            ) : null}
            {cashAmount > 0 ? (
              <>
                <Field label="Cash received (₹)" htmlFor="pay-cash" hint={change > 0 ? `Give back ${formatINR(change)}` : change < 0 ? `${formatINR(-change)} short` : "Exact"}>
                  <Input id="pay-cash" inputMode="decimal" autoFocus={mode === "CASH"} value={tendered} placeholder={paiseToRupees(cashAmount)} onChange={(event) => setTendered(event.target.value)} />
                </Field>
                <div className="flex flex-wrap gap-2">
                  {quick.map((value) => (
                    <Button key={value} size="sm" variant="outline" onClick={() => setTendered(paiseToRupees(value))}>
                      {formatINR(value)}
                    </Button>
                  ))}
                </div>
              </>
            ) : null}
            <Field label="Customer name (optional)" htmlFor="pay-name">
              <Input id="pay-name" value={name} onChange={(event) => setName(event.target.value)} />
            </Field>
            <Field label="Customer phone (optional)" htmlFor="pay-phone" hint="Coins, and finding the bill again later">
              <span className="flex gap-2">
                <Input
                  id="pay-phone"
                  inputMode="tel"
                  value={phone}
                  onChange={(event) => {
                    setPhone(event.target.value);
                    setAccount(null);
                  }}
                  onBlur={() => {
                    if (!offline) void lookUp();
                  }}
                />
                {offline ? null : (
                  <Button variant="outline" pending={looking} onClick={() => void lookUp()}>
                    Look up
                  </Button>
                )}
              </span>
            </Field>
            {account?.membership ? (
              <div className="flex flex-col gap-2 rounded-control border border-line bg-canvas p-3">
                <p>
                  Member: <span className="font-semibold">{account.membership.planName}</span>
                  {account.membership.status === "EXPIRED" ? " (ended, deposit left)" : ""}. Deposit {formatINR(account.membership.depositBalance)}
                  {account.membership.bonusBalance ? `, bonus ${formatINR(account.membership.bonusBalance)}` : ""}.
                </p>
                <Field label="Pay from membership (₹)" htmlFor="pay-member" hint={`Up to ${formatINR(memberMax)} on this bill; bonus pays at most 10%`}>
                  <span className="flex gap-2">
                    <Input id="pay-member" inputMode="decimal" value={member} onChange={(event) => setMember(event.target.value)} />
                    <Button variant="outline" disabled={memberMax === 0} onClick={() => setMember(paiseToRupees(memberMax))}>
                      Use {formatINR(memberMax)}
                    </Button>
                  </span>
                </Field>
              </div>
            ) : null}
            {account ? (
              account.registered ? (
                <div className="flex flex-col gap-2 rounded-control border border-brand-200 bg-brand-50 p-3">
                  <TagBadges tags={account.tags} empty={<Badge tone="info">First visit</Badge>} />
                  <p>
                    <span className="font-semibold">{account.name}</span> has <span className="font-semibold">{account.coinBalance} coins</span>. Up to {account.redeemable} on this bill. Ask before using them.
                  </p>
                  <Field label="Coins to use (1 coin = ₹1)" htmlFor="pay-coins">
                    <Input id="pay-coins" inputMode="numeric" value={coins} onChange={(event) => setCoins(event.target.value.replace(/\D/g, ""))} />
                  </Field>
                </div>
              ) : (
                <div className="flex flex-col gap-1">
                  <TagBadges tags={account.tags} empty={<Badge tone="info">First visit</Badge>} />
                  <p className="text-xs text-ink-500">No GroLo account on this number{account.pendingCoins ? ` yet (${account.pendingCoins} coins waiting)` : ""}. Coins earned now wait until they sign up.</p>
                </div>
              )
            ) : null}
          </div>
          {upiAmount > 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-control border border-line bg-canvas p-4">
              {upiId ? (
                <>
                  <UpiQr link={upiLink({ upiId, payee: shopName, amount: upiAmount, note: billRef })} />
                  <p className="text-base font-bold">{formatINR(upiAmount)}</p>
                  <p className="text-xs text-ink-500">{upiId} · check the money arrived before you print</p>
                </>
              ) : (
                <p className="text-center text-danger">Add your UPI id in Shop → Shop details to show a QR here.</p>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}
