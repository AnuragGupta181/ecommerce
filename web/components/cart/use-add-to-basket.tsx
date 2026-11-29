"use client";

import { useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { useAddToCart, type AddToCartInput } from "@/hooks/use-cart";
import { useRequireAuth } from "@/hooks/use-require-auth";
import { errorMessage } from "@/lib/api-error";
import { conflictMessage, shopConflict, type ShopConflict } from "@/lib/cart-conflict";

type Pending = { input: AddToCartInput; conflict: ShopConflict; label: string; onAdded?: () => void };

/**
 * One add-to-basket flow for every button: guests go to login and come back with the item
 * added; a basket holding another shop's items asks before starting over (409 CART_SHOP_CONFLICT).
 */
export function useAddToBasket() {
  const { guard } = useRequireAuth();
  const add = useAddToCart();
  const [pending, setPending] = useState<Pending | null>(null);

  const submit = (input: AddToCartInput, label: string, onAdded?: () => void) =>
    add.mutate(input, {
      onSuccess: () => {
        setPending(null);
        toast.success(`${label} is in your basket`);
        onAdded?.();
      },
      onError: (error) => {
        const conflict = shopConflict(error);
        if (conflict && !input.replaceCart) setPending({ input, conflict, label, onAdded });
        else {
          setPending(null);
          toast.error("Couldn't add to basket", { description: errorMessage(error) });
        }
      },
    });

  const addToBasket = (input: Omit<AddToCartInput, "replaceCart">, label: string, onAdded?: () => void) =>
    guard(() => submit(input, label, onAdded), { kind: "cart", variantId: input.variantId, quantity: input.quantity, branchId: input.branchId });

  const dialog = (
    <ConfirmDialog
      open={pending !== null}
      title="Start a new basket?"
      message={pending ? conflictMessage(pending.conflict) : ""}
      confirmLabel="Start new basket"
      cancelLabel="Keep current basket"
      destructive
      busy={add.isPending}
      onCancel={() => setPending(null)}
      onConfirm={() => pending && submit({ ...pending.input, replaceCart: true }, pending.label, pending.onAdded)}
    />
  );

  return { addToBasket, isPending: add.isPending, dialog };
}
