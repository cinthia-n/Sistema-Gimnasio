import { useMutation, useQueryClient } from "@tanstack/react-query";
import { cancelEnrollment } from "../services/enrollment.service";
import { invalidateAfterTransaction } from "../utils/invalidateAfterTransaction";

export function useCancelEnrollment() {

    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: ({ id, reason }: { id: number; reason: string }) =>
            cancelEnrollment(id, reason),

        onSuccess: () => invalidateAfterTransaction(queryClient),
    });

}
