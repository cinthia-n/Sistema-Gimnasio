import { useMutation, useQueryClient } from "@tanstack/react-query";
import { purchaseService } from "../services/purchase.service";
import { invalidateAfterTransaction } from "../utils/invalidateAfterTransaction";

export function useCreatePurchase() {

    const queryClient = useQueryClient();

    return useMutation({

        mutationFn: purchaseService.create,

        onSuccess: () => invalidateAfterTransaction(queryClient),

    });

}
