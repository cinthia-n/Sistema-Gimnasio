import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import {
    Box,
    Button,
    Chip,
    Paper,
    Tab,
    Tabs,
    TextField,
    Typography,
} from "@mui/material";

import DataTable from "../../components/table/DataTable";

import {
    getStockDailyReport,
    getStockMovements,
} from "../../services/stock.service";

const TYPE_LABELS: Record<string, string> = {
    INITIAL: "Stock inicial",
    SALE: "Venta",
    SALE_CANCEL: "Anulación de venta",
    PURCHASE: "Compra",
    PURCHASE_CANCEL: "Anulación de compra",
};

function todayLocal() {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export default function StockPage() {

    const [date, setDate] = useState(todayLocal());
    const [tab, setTab] = useState(0);

    const { data: report } = useQuery({
        queryKey: ["stock-daily-report", date],
        queryFn: () => getStockDailyReport(date),
    });

    const { data: movements = [] } = useQuery({
        queryKey: ["stock-movements", date],
        queryFn: () => getStockMovements({ date }),
    });

    const reportRows = (report?.rows ?? [])
        .filter((r: any) => r.active || r.movementsCount > 0 || r.opening !== 0)
        .map((r: any) => ({
            id: r.productId,
            ...r,
            statusLabel:
                r.closing !== r.currentStock && date === todayLocal()
                    ? "Revisar"
                    : "",
        }));

    const movementRows = movements.map((m: any) => ({
        id: m.id,
        time: new Date(m.createdAt).toLocaleString(),
        product: m.product?.name ?? "",
        type: TYPE_LABELS[m.type] ?? m.type,
        quantity: m.quantity > 0 ? `+${m.quantity}` : String(m.quantity),
        stockAfter: m.stockAfter,
        reference: m.referenceId ? `#${m.referenceId}` : "",
        user: m.createdBy?.fullName ?? m.createdBy?.username ?? "",
    }));

    const reportColumns = [
        { field: "name", headerName: "Producto" },
        { field: "opening", headerName: "Stock inicial", align: "right" as const },
        { field: "purchases", headerName: "Compras (+)", align: "right" as const },
        { field: "saleCancels", headerName: "Anul. ventas (+)", align: "right" as const },
        { field: "sales", headerName: "Ventas (−)", align: "right" as const },
        { field: "purchaseCancels", headerName: "Anul. compras (−)", align: "right" as const },
        { field: "closing", headerName: "Stock final", align: "right" as const },
        {
            field: "statusLabel",
            headerName: "",
            render: (row: any) =>
                row.statusLabel ? (
                    <Chip size="small" color="warning" label={row.statusLabel} />
                ) : null,
        },
    ];

    const movementColumns = [
        { field: "time", headerName: "Fecha y hora" },
        { field: "product", headerName: "Producto" },
        { field: "type", headerName: "Movimiento" },
        { field: "quantity", headerName: "Cantidad", align: "right" as const },
        { field: "stockAfter", headerName: "Stock resultante", align: "right" as const },
        { field: "reference", headerName: "Ref." },
        { field: "user", headerName: "Usuario" },
    ];

    return (
        <Box>

            <Typography variant="h4" sx={{ mb: 2 }}>
                Control de stock
            </Typography>

            <Paper sx={{ p: 2, mb: 2, display: "flex", gap: 2, alignItems: "center", flexWrap: "wrap" }}>
                <TextField
                    type="date"
                    label="Día"
                    size="small"
                    value={date}
                    onChange={(e) => e.target.value && setDate(e.target.value)}
                    InputLabelProps={{ shrink: true }}
                />
                <Button variant="outlined" onClick={() => setDate(todayLocal())}>
                    Hoy
                </Button>
                <Button variant="outlined" onClick={() => window.print()}>
                    Imprimir
                </Button>
                <Typography variant="body2" color="text.secondary">
                    El stock inicial de un día es siempre el stock final del día anterior.
                </Typography>
            </Paper>

            <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}>
                <Tab label="Reporte del día" />
                <Tab label="Movimientos" />
            </Tabs>

            {tab === 0 && (
                <DataTable columns={reportColumns} rows={reportRows} />
            )}

            {tab === 1 && (
                <DataTable columns={movementColumns} rows={movementRows} />
            )}

        </Box>
    );
}
