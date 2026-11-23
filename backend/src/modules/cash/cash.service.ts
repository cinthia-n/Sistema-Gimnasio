import { Injectable, BadRequestException } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service';

import { CreateCashMovementDto } from './dto/create-cash-movement.dto';

import { Prisma } from '@prisma/client';

//import { OpenCashDto } from './dto/open-cash.dto';

import {
  CashMovementType,
  CashReferenceType,
  PaymentMethod,
} from '@prisma/client';
import { OpenCashDto } from './dto/open-cash.dto';
import { CloseCashDto } from './dto/close-cash.dto';

type PrismaTransaction = Prisma.TransactionClient;

@Injectable()
export class CashService {

  constructor(
    private readonly prisma: PrismaService,
  ) {}

  async create(dto: CreateCashMovementDto) {

    return this.prisma.cashMovement.create({
      data: dto,
    });

  }

  async registerIncome(
    data: {
        concept: string;
        amount: number;
        paymentMethod?: PaymentMethod;
        referenceType?: CashReferenceType;
        referenceId?: number;
        createdById: number;
        notes?: string;
    },
        tx?: PrismaTransaction,
    ) {
        const prisma = tx ?? this.prisma;

        if (data.paymentMethod === PaymentMethod.CASH) {
            const opened = await prisma.cashClosing.findFirst({
                where: { status: "OPEN" },
            });

          if (!opened) {
              throw new BadRequestException(
                  "Debe abrir la caja antes de registrar transacciones en efectivo.",
              );
          }
      }

    return prisma.cashMovement.create({
        data: {
        type: CashMovementType.INCOME,
        ...data,
        },
    });
    }

    async registerExpense(
        data: {
        concept: string;
        amount: number;
        paymentMethod?: PaymentMethod;
        referenceType?: CashReferenceType;
        referenceId?: number;
        createdById: number;
        notes?: string;
        },
        tx?: PrismaTransaction,
    ) {
        const prisma = tx ?? this.prisma;
        
        if (data.paymentMethod === PaymentMethod.CASH) {
        const opened = await prisma.cashClosing.findFirst({
            where: { status: "OPEN" },
        });

        if (!opened) {
            throw new BadRequestException(
                "Debe abrir la caja antes de registrar transacciones en efectivo.",
            );
        }
    }
    return prisma.cashMovement.create({
        data: {
        type: CashMovementType.EXPENSE,
        ...data,
        },
    });
    }

  async openCash(dto: OpenCashDto) {

    const opened =
      await this.prisma.cashClosing.findFirst({

        where: {
          status: "OPEN",
        },

      });

    if (opened) {

      throw new BadRequestException("Ya existe una caja abierta.");
    }

    return this.prisma.cashClosing.create({

    data: {

      openingCash: dto.openingCash,

      observations: dto.observations,

      openedById: dto.openedById,

    },

    });

  }

  async closeCash(dto: CloseCashDto) {

    const cash =
      await this.prisma.cashClosing.findFirst({

        where: {
            status: "OPEN",
        },

      });

    if (!cash) {

      throw new BadRequestException("No existe una caja abierta.");
    }

    const movements =
      await this.prisma.cashMovement.findMany({

        where: {

          movementDate: {
            gte: cash.openingDate,
          },

          paymentMethod: "CASH",

        },

      });

    const income =
      movements
        .filter(m => m.type === "INCOME")
        .reduce(
          (sum, m) =>
            sum + Number(m.amount),
          0,
        );

    const expense =
      movements
        .filter(m => m.type === "EXPENSE")
        .reduce(
          (sum, m) =>
            sum + Number(m.amount),
          0,
        );

    const expectedCash =
      Number(cash.openingCash) +
      income -
      expense;

    const difference =
      Number(dto.countedCash) -
      expectedCash;

    return this.prisma.cashClosing.update({

      where: {
        id: cash.id,
      },

      data: {

        closingDate: new Date(),

        countedCash: dto.countedCash,

        expectedCash,

        difference,

        observations: dto.observations,

        closedById: dto.closedById,

        status: "CLOSED",

      },

    });

  }
  // Cálculo único de los totales de una caja, compartido por la caja actual
  // y el historial de cierres para que ambos siempre coincidan.
  // Las anulaciones (reversos) se descuentan del ingreso que anulan, y solo
  // los egresos en efectivo afectan el saldo de la caja.
  private summarizeMovements(
    movements: {
      type: string;
      referenceType: string | null;
      paymentMethod: string | null;
      amount: unknown;
    }[],
    openingCash: number,
  ) {

    const sumBy = (type: string, referenceType: string, method: string) =>
      movements
        .filter(m =>
          m.type === type &&
          m.referenceType === referenceType &&
          m.paymentMethod === method,
        )
        .reduce((sum, m) => sum + Number(m.amount), 0);

    const membershipCash =
      sumBy("INCOME", "MEMBERSHIP_PAYMENT", "CASH") -
      sumBy("EXPENSE", "MEMBERSHIP_PAYMENT_REVERSAL", "CASH");

    const membershipQr =
      sumBy("INCOME", "MEMBERSHIP_PAYMENT", "QR") -
      sumBy("EXPENSE", "MEMBERSHIP_PAYMENT_REVERSAL", "QR");

    const salesCash =
      sumBy("INCOME", "PRODUCT_SALE", "CASH") -
      sumBy("EXPENSE", "PRODUCT_SALE_REVERSAL", "CASH");

    const salesQr =
      sumBy("INCOME", "PRODUCT_SALE", "QR") -
      sumBy("EXPENSE", "PRODUCT_SALE_REVERSAL", "QR");

    const grossExpenses = movements
      .filter(m =>
        m.type === "EXPENSE" &&
        m.paymentMethod === "CASH" &&
        m.referenceType !== "PRODUCT_SALE_REVERSAL" &&
        m.referenceType !== "MEMBERSHIP_PAYMENT_REVERSAL",
      )
      .reduce((sum, m) => sum + Number(m.amount), 0);

    const purchaseReversalsCash = sumBy("INCOME", "PURCHASE_REVERSAL", "CASH");

    const expenses = grossExpenses - purchaseReversalsCash;
    const totalCashIncome = membershipCash + salesCash;
    const totalQrIncome = membershipQr + salesQr;
    const expectedCash = openingCash + totalCashIncome - expenses;

    return {
      membershipCash,
      membershipQr,
      salesCash,
      salesQr,
      totalCashIncome,
      totalQrIncome,
      expenses,
      expectedCash,
    };
  }

  async getCurrentCashSummary() {

    const cash = await this.prisma.cashClosing.findFirst({
        where: { status: "OPEN" },
    });

    if (!cash) {
        throw new BadRequestException("No existe una caja abierta.");
    }

    const movements = await this.prisma.cashMovement.findMany({
        where: { movementDate: { gte: cash.openingDate } },
    });

    const summary = this.summarizeMovements(
        movements,
        Number(cash.openingCash),
    );

    return {
        openingCash: Number(cash.openingCash),
        ...summary,
        openingDate: cash.openingDate,
    };
}

  async findAll() {

    return this.prisma.cashMovement.findMany({

      include: {
        createdBy: true,
      },

      orderBy: {
        movementDate: 'desc',
      },

    });

  }

  async getCurrentCash() {

    return this.prisma.cashClosing.findFirst({

      where: {
        status: "OPEN",
      },

      orderBy: {
        openingDate: "desc",
      },

    });

  }

  async findHistory() {
  return this.prisma.cashClosing.findMany({
    include: {
      openedBy: {
        select: {
          id: true,
          fullName: true,
        },
      },
      closedBy: {
        select: {
          id: true,
          fullName: true,
        },
      },
    },
    orderBy: {
      openingDate: "desc",
    },
  });
  }

  async findHistoryDetail(id: number) {

    const cash = await this.prisma.cashClosing.findUnique({

      where: {
        id,
      },

      include: {

        openedBy: true,

        closedBy: true,

      },

    });

    if (!cash) {

      throw new Error("Cierre de caja no encontrado");

    }

    const movements =
      await this.prisma.cashMovement.findMany({

        where: {

          movementDate: {

            gte: cash.openingDate,

            lte: cash.closingDate ?? new Date(),

          },

        },

      });

    const summary = this.summarizeMovements(
      movements,
      Number(cash.openingCash),
    );

    return {

      ...cash,

      membershipCash: summary.membershipCash,

      membershipQr: summary.membershipQr,

      salesCash: summary.salesCash,

      salesQr: summary.salesQr,

      expenses: summary.expenses,

    };

  }

}