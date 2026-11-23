import { useMutation, useQueryClient } from "@tanstack/react-query";
import { purchaseService } from "../services/purchase.service";
import { invalidateAfterTransaction } from "../utils/invalidateAfterTransaction";

export function useCancelPurchase() {

    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({ id, reason }: { id: number; reason: string }) =>
            purchaseService.cancel(id, reason),

        onSuccess: () => invalidateAfterTransaction(queryClient),
    });

}
