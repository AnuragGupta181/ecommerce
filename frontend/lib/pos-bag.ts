/** Counter bags (parked bills) live in the browser, so a refresh or a dropped connection loses nothing. */

export type Discount = { type: "FLAT" | "PERCENT"; value: number };

export type BagLine = {
  id: string;
  listingId: string;
  /** Pieces, or grams for loose goods; 0 while the cashier types a weight. */
  quantity: number;
  /** Cashier's price per piece or per kg. */
  price?: number;
  discount?: Discount;
};

export type Bag = {
  id: string;
  /** Sent as clientId, so a retried save never bills twice. */
  clientId: string;
  label: string;
  lines: BagLine[];
  extras: { extraId: string; quantity: number }[];
  billDiscount?: Discount;
  customerName: string;
  customerPhone: string;
  createdAt: number;
};

export type BagState = { bags: Bag[]; activeId: string };

const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

export function newBag(number: number): Bag {
  return { id: newId(), clientId: newId().replaceAll("-", ""), label: `Bag ${number}`, lines: [], extras: [], customerName: "", customerPhone: "", createdAt: Date.now() };
}

export function freshState(): BagState {
  const bag = newBag(1);
  return { bags: [bag], activeId: bag.id };
}

const storageKey = (branchId: string) => `haat-pos-bags:${branchId}`;

export function loadBags(branchId: string): BagState {
  try {
    const raw = window.localStorage.getItem(storageKey(branchId));
    const parsed = raw ? (JSON.parse(raw) as BagState) : null;
    if (parsed?.bags?.length && parsed.bags.some((bag) => bag.id === parsed.activeId)) return parsed;
  } catch {
    // Private mode or blocked storage: start clean.
  }
  return freshState();
}

export function saveBags(branchId: string, state: BagState) {
  try {
    window.localStorage.setItem(storageKey(branchId), JSON.stringify(state));
  } catch {
    // Storage full or blocked: bags still work for this session.
  }
}

/** Scanning the same pack again adds one; loose goods get a new line to weigh. */
export function addToBag(bag: Bag, listingId: string, unit: "PIECE" | "WEIGHT"): { bag: Bag; lineId: string } {
  if (unit === "PIECE") {
    const existing = bag.lines.find((line) => line.listingId === listingId && line.price === undefined && !line.discount);
    if (existing) return { bag: { ...bag, lines: bag.lines.map((line) => (line.id === existing.id ? { ...line, quantity: line.quantity + 1 } : line)) }, lineId: existing.id };
  }
  const line: BagLine = { id: newId(), listingId, quantity: unit === "PIECE" ? 1 : 0 };
  return { bag: { ...bag, lines: [...bag.lines, line] }, lineId: line.id };
}

/** UPI deep link the customer's app opens from a QR: payee, name, amount in rupees, note. */
export function upiLink({ upiId, payee, amount, note }: { upiId: string; payee: string; amount: number; note: string }): string {
  const params = new URLSearchParams({ pa: upiId, pn: payee, am: (amount / 100).toFixed(2), cu: "INR", tn: note });
  return `upi://pay?${params.toString()}`;
}
