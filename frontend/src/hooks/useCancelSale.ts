import { useMutation, useQueryClient } from "@tanstack/react-query";
import { cancelSale } from "../services/sale.service";
import { invalidateAfterTransaction } from "../utils/invalidateAfterTransaction";

export function useCancelSale() {

    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({ id, reason }: { id: number; reason: string }) =>
            cancelSale(id, reason),

        onSuccess: () => invalidateAfterTransaction(queryClient),
    });

}
