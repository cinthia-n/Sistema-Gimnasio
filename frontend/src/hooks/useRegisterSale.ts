import { useMutation, useQueryClient } from "@tanstack/react-query";

import { registerSale } from "../services/sale.service";
import { invalidateAfterTransaction } from "../utils/invalidateAfterTransaction";

export function useRegisterSale() {

    const queryClient = useQueryClient();

    return useMutation({

        mutationFn: registerSale,

        onSuccess: () => invalidateAfterTransaction(queryClient),

    });

}
