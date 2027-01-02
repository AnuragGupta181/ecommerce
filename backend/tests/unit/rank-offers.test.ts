import { describe, expect, it } from "vitest";
import { rankOffers, type Offer } from "../../src/modules/listings/offers.service.js";
import type { OfferLabel } from "../../src/modules/listings/listings.types.js";

function offer(id: string, label: OfferLabel, price: number, deliveryFee: number, distanceKm: number | null): Offer {
  return {
    listingId: id,
    variantId: "v1",
    price,
    mrp: price,
    discountPercent: 0,
    limitedOffer: null,
    inStock: label !== "OUT_OF_STOCK",
    stockLeft: null,
    label,
    shop: {
      branchId: id,
      branchName: id,
      vendorId: id,
      vendorSlug: id,
      vendorName: id,
      logoUrl: null,
      isOpen: label !== "CLOSED",
      statusMessage: null,
      distanceKm,
      deliveryFee,
      freeDeliveryAbove: null,
      deliverable: label !== "TOO_FAR",
      returns: { online: false, replaceAtShop: true, refundAtShop: true },
    },
  };
}

const ids = (offers: Offer[]) => offers.map((o) => o.listingId);

describe("rankOffers", () => {
  it("puts shops that can take the order before cheaper closed ones", () => {
    const ranked = rankOffers([offer("near-closed", "CLOSED", 15_300, 1_500, 0.1), offer("far-open", "AVAILABLE", 15_900, 7_400, 9.2)]);
    expect(ids(ranked)).toEqual(["far-open", "near-closed"]);
  });

  it("orders open shops by price plus delivery fee, then distance", () => {
    const ranked = rankOffers([
      offer("near-dear", "AVAILABLE", 10_000, 1_500, 0.5),
      offer("far-cheap", "AVAILABLE", 7_000, 2_000, 4),
      offer("tie-far", "AVAILABLE", 9_000, 1_000, 6),
      offer("tie-near", "AVAILABLE", 9_500, 500, 2),
    ]);
    expect(ids(ranked)).toEqual(["far-cheap", "tie-near", "tie-far", "near-dear"]);
  });
});
