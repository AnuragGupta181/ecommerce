"use client";

import { useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { useSession } from "@/components/providers";
import { useAddToBasket } from "@/components/cart/use-add-to-basket";
import { api } from "@/lib/client/api";
import { errorMessage } from "@/lib/api-error";
import { INTENT_PARAM, parseIntent, withoutIntent } from "@/lib/intent";

/**
 * Finishes what a guest started before we asked them to sign in: back on the page, signed in,
 * the item goes into the basket (or wishlist, or the shop's chat opens) and the intent leaves
 * the URL so a reload doesn't repeat it.
 */
export function PendingIntent() {
  const { signedIn } = useSession();
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { addToBasket, dialog } = useAddToBasket();
  const handled = useRef<string | null>(null);
  const raw = params.get(INTENT_PARAM);

  useEffect(() => {
    if (!signedIn || !raw || handled.current === raw) return;
    handled.current = raw;
    const search = params.toString();
    router.replace(withoutIntent(`${pathname}${search ? `?${search}` : ""}`), { scroll: false });

    const intent = parseIntent(raw);
    if (!intent) return;
    if (intent.kind === "cart") {
      addToBasket({ variantId: intent.variantId, quantity: intent.quantity, branchId: intent.branchId }, "Your item");
      return;
    }
    if (intent.kind === "chat") {
      api
        .post<{ id: string }>(`/chat/vendors/${intent.vendorId}`)
        .then((conversation) => router.push(`/chat/${conversation.id}`))
        .catch((error: unknown) => toast.error("Couldn't open chat", { description: errorMessage(error) }));
      return;
    }
    api
      .put(`/wishlist/${intent.productId}`)
      .then(() => {
        toast.success("Saved to your wishlist");
        queryClient.invalidateQueries({ queryKey: ["wishlist"] });
        router.refresh();
      })
      .catch((error: unknown) => toast.error("Couldn't save to wishlist", { description: errorMessage(error) }));
  }, [signedIn, raw, params, pathname, router, queryClient, addToBasket]);

  return dialog;
}
