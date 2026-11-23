import { useMutation, useQueryClient } from '@tanstack/react-query';

import {

    createEnrollment,

} from '../services/enrollment.service';
import { invalidateAfterTransaction } from '../utils/invalidateAfterTransaction';

export function useRegisterEnrollment() {

    const queryClient = useQueryClient();

    return useMutation({

        mutationFn: createEnrollment,

        onSuccess: () => invalidateAfterTransaction(queryClient),

    });

}
