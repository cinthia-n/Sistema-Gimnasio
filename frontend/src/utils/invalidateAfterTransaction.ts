import type { QueryClient } from "@tanstack/react-query";

// Una venta, compra, inscripción, pago o anulación cambia a la vez el stock,
// la caja, el dashboard y los listados. Se refrescan todos juntos para que
// ninguna pantalla muestre datos viejos (por ejemplo, el stock sin descontar).
const KEYS_AFFECTED_BY_TRANSACTIONS = [
    "sales",
    "purchases",
    "enrollments",
    "products",
    "available-products",
    "payments",
    "pending-payments",
    "pending-memberships",
    "cash-summary",
    "current-cash",
    "cash-history",
    "cash-history-detail",
    "dashboard",
    "stock-daily-report",
    "stock-movements",
];

export function invalidateAfterTransaction(queryClient: QueryClient) {
    KEYS_AFFECTED_BY_TRANSACTIONS.forEach((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
    );
}
