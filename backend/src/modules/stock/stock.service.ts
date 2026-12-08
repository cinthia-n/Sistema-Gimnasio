import { BadRequestException, Injectable } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class StockService {
  constructor(private readonly prisma: PrismaService) {}

  private parseDay(date?: string) {
    const base = date ? new Date(`${date}T00:00:00`) : new Date();

    if (isNaN(base.getTime())) {
      throw new BadRequestException('Fecha inválida (use AAAA-MM-DD)');
    }

    const start = new Date(base);
    start.setHours(0, 0, 0, 0);

    const end = new Date(start);
    end.setDate(end.getDate() + 1);

    return { start, end };
  }

  /**
   * Lista de movimientos (más recientes primero), con filtros opcionales.
   */
  async findMovements(params: {
    productId?: number;
    date?: string;
    limit?: number;
  }) {
    const where: any = {};

    if (params.productId) {
      where.productId = params.productId;
    }

    if (params.date) {
      const { start, end } = this.parseDay(params.date);
      where.createdAt = { gte: start, lt: end };
    }

    return this.prisma.stockMovement.findMany({
      where,
      orderBy: { id: 'desc' },
      take: Math.min(params.limit ?? 300, 1000),
      include: {
        product: { select: { id: true, name: true } },
        createdBy: { select: { id: true, username: true, fullName: true } },
      },
    });
  }

  /**
   * Reporte del día: por producto, stock inicial, entradas, salidas y
   * stock final. El stock inicial de un día es, por construcción, el stock
   * final del día anterior (el último stockAfter registrado).
   */
  async dailyReport(date?: string) {
    const { start, end } = this.parseDay(date);

    // Último movimiento de cada producto ANTES del día = stock inicial
    const lastBefore = await this.prisma.stockMovement.groupBy({
      by: ['productId'],
      where: { createdAt: { lt: start } },
      _max: { id: true },
    });

    const lastIds = lastBefore
      .map((r) => r._max.id)
      .filter((id): id is number => id !== null);

    const openingRows = lastIds.length
      ? await this.prisma.stockMovement.findMany({
          where: { id: { in: lastIds } },
          select: { productId: true, stockAfter: true },
        })
      : [];

    const opening = new Map<number, number>(
      openingRows.map((r) => [r.productId, r.stockAfter]),
    );

    const movements = await this.prisma.stockMovement.findMany({
      where: { createdAt: { gte: start, lt: end } },
      orderBy: { id: 'asc' },
    });

    const products = await this.prisma.product.findMany({
      select: { id: true, name: true, stock: true, active: true },
      orderBy: { name: 'asc' },
    });

    const rows = products.map((p) => {
      const mine = movements.filter((m) => m.productId === p.id);

      const sum = (types: string[]) =>
        mine
          .filter((m) => types.includes(m.type))
          .reduce((acc, m) => acc + m.quantity, 0);

      const openingStock = opening.get(p.id) ?? 0;
      const last = mine.length ? mine[mine.length - 1].stockAfter : openingStock;

      return {
        productId: p.id,
        name: p.name,
        active: p.active,
        opening: openingStock,
        purchases: sum(['PURCHASE']),
        sales: Math.abs(sum(['SALE'])),
        saleCancels: sum(['SALE_CANCEL']),
        purchaseCancels: Math.abs(sum(['PURCHASE_CANCEL'])),
        closing: last,
        currentStock: p.stock,
        movementsCount: mine.length,
      };
    });

    return {
      date: start.toISOString().slice(0, 10),
      rows,
    };
  }
}
