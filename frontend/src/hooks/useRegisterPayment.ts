import { useMutation, useQueryClient } from "@tanstack/react-query";

import { registerPayment } from "../services/payment.service";
import { invalidateAfterTransaction } from "../utils/invalidateAfterTransaction";

export function useRegisterPayment() {

    const queryClient = useQueryClient();

    return useMutation({

        mutationFn: registerPayment,

        onSuccess: () => invalidateAfterTransaction(queryClient),

    });

}
