import api from "../api/axios";

export async function getStockDailyReport(date?: string) {
    const { data } = await api.get("/stock/daily-report", {
        params: date ? { date } : {},
    });
    return data;
}

export async function getStockMovements(params: {
    date?: string;
    productId?: number;
}) {
    const { data } = await api.get("/stock/movements", { params });
    return data;
}
