import { Prisma, StockMovementType } from '@prisma/client';

/**
 * Registra un movimiento de stock dentro de la MISMA transacción que
 * modificó el stock. Lee el stock resultante después del cambio, así el
 * historial siempre refleja el valor real guardado.
 */
export async function recordStockMovement(
  tx: Prisma.TransactionClient,
  data: {
    productId: number;
    type: StockMovementType;
    quantity: number; // con signo: negativo = baja, positivo = sube
    referenceId?: number;
    createdById?: number;
  },
) {
  const product = await tx.product.findUnique({
    where: { id: data.productId },
    select: { stock: true },
  });

  await tx.stockMovement.create({
    data: {
      productId: data.productId,
      type: data.type,
      quantity: data.quantity,
      stockAfter: product?.stock ?? 0,
      referenceId: data.referenceId,
      createdById: data.createdById,
    },
  });
}
