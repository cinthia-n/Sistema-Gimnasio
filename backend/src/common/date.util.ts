export function isSameDay(date: Date, reference: Date = new Date()): boolean {
    return (
        date.getFullYear() === reference.getFullYear() &&
        date.getMonth() === reference.getMonth() &&
        date.getDate() === reference.getDate()
    );
}

/**
 * Fecha de vencimiento de una inscripción (último día vigente, 23:59:59.999).
 *
 * - Duraciones en múltiplos de 30 días (30, 60, 90…) se cuentan en MESES de
 *   calendario: del 7/12 al 6/01 (1 mes), sin importar si el mes tiene 28,
 *   29, 30 o 31 días. Si el día de inicio no existe en el mes de destino
 *   (ej. 31/01 + 1 mes), vence el último día de ese mes (28 o 29/02).
 * - Cualquier otra duración (1 día = sesión, 15 días, etc.) se cuenta en días
 *   corridos: la sesión vence el mismo día.
 */
export function calculateEnrollmentEndDate(
    start: Date,
    durationDays: number,
): Date {

    let end: Date;

    if (durationDays >= 30 && durationDays % 30 === 0) {

        const months = durationDays / 30;
        const year = start.getFullYear();
        const month = start.getMonth();
        const day = start.getDate();

        // Último día del mes de destino
        const lastDayOfTarget = new Date(year, month + months + 1, 0).getDate();

        end = day > lastDayOfTarget
            ? new Date(year, month + months, lastDayOfTarget)
            : new Date(year, month + months, day - 1);

    } else {

        end = new Date(start);
        end.setDate(end.getDate() + Math.max(durationDays - 1, 0));

    }

    end.setHours(23, 59, 59, 999);

    return end;
}
