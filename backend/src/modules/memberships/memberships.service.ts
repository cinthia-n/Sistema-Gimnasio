import { Injectable, NotFoundException, BadRequestException, } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RegisterMembershipDto } from './dto/register-membership.dto';
import { FinancialService } from '../financial/financial.service';
import { Service } from '@prisma/client';
import { CashService } from '../cash/cash.service';
import { isSameDay } from '../../common/date.util';
import { ForbiddenException } from '@nestjs/common';
@Injectable()
export class MembershipsService {
    constructor(
    private readonly prisma: PrismaService,
    private readonly financialService: FinancialService,
    private readonly cashService: CashService,
  ) {}

  
  private calculateBalance(

    finalPrice: number,

    paidAmount: number,

  ) {

    const balance = finalPrice - paidAmount;

    return balance < 0

        ? 0

        : balance;

  }

  /**
   * Código correlativo por mes: GYM-AAAAMM-NNN (ej. GYM-202612-001).
   * Las inscripciones por sesión (1 día de duración) usan SES-AAAAMM-NNN.
   * El número reinicia en 001 cada mes y sigue hasta el último día.
   * Usa un contador atómico dentro de la misma transacción de la
   * inscripción: dos registros simultáneos nunca reciben el mismo número,
   * y si la inscripción falla, el número no se consume.
   */
  private async generateCode(tx: PrismaService | any, isSession = false) {

    const now = new Date();

    const yearMonth = `${now.getFullYear()}${String(
        now.getMonth() + 1,
    ).padStart(2, '0')}`;

    // Las inscripciones por sesión (vigentes un solo día) llevan su propio
    // correlativo mensual (SES-AAAAMM-NNN) y no consumen el de GYM.
    const prefix = isSession ? 'SES' : 'GYM';
    const period = isSession ? `S${yearMonth}` : yearMonth;

    for (let attempt = 0; attempt < 5; attempt++) {

      const counter = await tx.enrollmentCounter.upsert({
        where: { period },
        create: { period, last: 1 },
        update: { last: { increment: 1 } },
      });

      const code = `${prefix}-${yearMonth}-${String(counter.last).padStart(3, '0')}`;

      // Seguridad extra: no reutilizar un código ya existente
      const exists = await tx.clientService.findUnique({
        where: { membershipCode: code },
        select: { id: true },
      });

      if (!exists) {
        return code;
      }
    }

    throw new BadRequestException(
      'No se pudo generar el código de la inscripción, intente de nuevo',
    );

  }

  async findByCode(code: string) {
  return this.prisma.clientService.findUnique({
    where: {
      membershipCode: code,
    },
    include: {
      client: true,
      service: true,
      promotion: true,
      payments: true,
    },
  });
}

async register(dto: RegisterMembershipDto) {

  return this.prisma.$transaction(async (tx) => {

    //--------------------------------------------------
    // 1. Obtener o crear cliente
    //--------------------------------------------------

    let client;

    if (dto.existingClient) {

      client = await tx.client.findUnique({
        where: {
          id: dto.clientId,
        },
      });

      if (!client) {
        throw new NotFoundException('Cliente no encontrado');
      }

    } else {

      if (!dto.client) {
        throw new BadRequestException('Datos del cliente requeridos');
      }

      // La CI es única: si ya existe, se avisa en vez de fallar con un 500.
      const existingByCi = await tx.client.findUnique({
        where: { ci: dto.client.ci },
      });

      if (existingByCi) {
        throw new BadRequestException(
          `Ya existe un cliente con la CI ${dto.client.ci} (${existingByCi.fullName}). Use "Cliente existente" para inscribirlo.`,
        );
      }

      client = await tx.client.create({
        data: {
          fullName: dto.client.fullName,
          ci: dto.client.ci,
          phone: dto.client.phone,
          //isStudent: dto.client.isStudent,
        },
      });

    }

    
    //--------------------------------------------------
    // 2. Obtener servicio
    //--------------------------------------------------

    let service: Service | null = null;

    if (dto.serviceId) {

      service =
        await tx.service.findUnique({
          where: {
            id: dto.serviceId,
          },
        });

      if (!service) {
        throw new NotFoundException(
          'Servicio no encontrado',
        );
      }
    }
    ///--------------------------------------------------
// 3. Obtener promoción
//--------------------------------------------------

    const promotion = dto.promotionId
      ? await tx.promotion.findUnique({
       where: {
          id: dto.promotionId,
        },
      })
    : null;

    if (dto.promotionId && !promotion) {
      throw new NotFoundException(
        'Promoción no encontrada',
      );
    }

    //--------------------------------------------------
    // 4. Calcular precios
    //--------------------------------------------------

    let basePrice: number;
    let finalPrice: number;
    let discount = 0;
    let durationDays: number;

    //--------------------------------------------------
  // INSCRIPCIÓN POR PROMOCIÓN
    //--------------------------------------------------

    if (promotion) {

      if (promotion.price === null) {
        throw new BadRequestException(
          'La promoción no tiene un precio configurado',
        );
      }

      basePrice = Number(promotion.price);

      finalPrice = basePrice;

      durationDays = promotion.durationDays;

    }
      //--------------------------------------------------
    // INSCRIPCIÓN POR SERVICIO
    //--------------------------------------------------

    else {

      if (!service) {
        throw new BadRequestException(
          'Debe seleccionar un servicio o una promoción',
        );
      }

      if (dto.isStudent) {

        const studentPrice = await tx.servicePrice.findFirst({
          where: { serviceId: service.id, isStudent: true },
        });

        if (!studentPrice) {
          throw new BadRequestException(
            'No existe una tarifa configurada para estudiantes para este servicio',
          );
        }

        basePrice = Number(studentPrice.price);

      } else {

        basePrice = Number(
          service.basePrice,
        );

      }

      finalPrice = basePrice;

      durationDays =
        service.durationDays;
    }

    if (!dto.payments?.length) {
    throw new BadRequestException('Debe registrar al menos un pago');
    }

    if (dto.payments.some(p => !Number.isFinite(Number(p.amount)) || Number(p.amount) < 0)) {
      throw new BadRequestException('Los montos de pago no pueden ser negativos');
    }

    // Las líneas en cero (filas vacías del formulario) no generan movimientos.
    const paymentLines = dto.payments.filter(p => Number(p.amount) > 0);

    if (!paymentLines.length) {
      throw new BadRequestException('Debe registrar al menos un pago mayor a cero');
    }

    const paidAmount = paymentLines.reduce(
      (sum, p) => sum + Number(p.amount),
      0,
    );

    if (paidAmount > finalPrice + 0.01) {
      throw new BadRequestException(
        `El pago (Bs ${paidAmount}) excede el precio de la inscripción (Bs ${finalPrice})`,
      );
    }

    const balanceDue = this.calculateBalance(finalPrice, paidAmount);
    //--------------------------------------------------
    // 5. Crear código
    //--------------------------------------------------

    const membershipCode =
      await this.generateCode(tx, durationDays === 1);

    //--------------------------------------------------
    // 6. Fechas
    //--------------------------------------------------

    // La inscripción es válida desde hoy y cuenta el día de inicio:
    // una sesión (1 día) vence hoy y un mensual (30 días) vence 29 días
    // después. Se fija el fin del día para que el cliente pueda ingresar
    // durante toda la jornada del último día.
    const startDate = new Date();

    const endDate = new Date();

    endDate.setDate(
      endDate.getDate() + Math.max(durationDays - 1, 0),
    );

    endDate.setHours(23, 59, 59, 999);

    //--------------------------------------------------
    // 7. Crear inscripción
    //--------------------------------------------------

    const enrollment =
      await tx.clientService.create({

        data: {

          clientId: client.id,

          serviceId: service?.id ?? null,

          promotionId: promotion?.id ?? null,

          membershipCode,

          startDate,

          endDate,

          basePrice,

          isStudent: promotion
                      ? false
                      : dto.isStudent,

          discount,

          finalPrice,

          paidAmount,

          balanceDue,

        },

      });

    //--------------------------------------------------
    // 8. Registrar primer pago
    //--------------------------------------------------

    for (const paymentLine of paymentLines) {

      const payment = await tx.payment.create({
        data: {
            clientServiceId: enrollment.id,
            userId: dto.userId,
            amount: paymentLine.amount,
            paymentMethod: paymentLine.paymentMethod,
            reference: paymentLine.reference,
        },
      });

      await this.financialService.registerMembershipPayment({
        membershipCode: enrollment.membershipCode,
        amount: Number(payment.amount),
        paymentMethod: payment.paymentMethod,
        paymentId: payment.id,
        userId: payment.userId,
      }, tx);

    }
    //--------------------------------------------------
    // 9. Retornar inscripción completa
    //--------------------------------------------------

    return tx.clientService.findUnique({

      where: {

        id: enrollment.id,

      },

      include: {

        client: true,

        service: true,

        promotion: true,

        payments: true,

      },

    });

  });

}

async findAll(){
  return this.prisma.clientService.findMany({
    include: {
      client: true,
      service: true,
      promotion: true,
      payments: true,
    },
    orderBy:{
      id: 'desc',
    },
  });
}

async cancel(id: number, cancelledById: number, cancelledByRole: string, reason: string) {

    if (!reason?.trim()) {
        throw new BadRequestException('Debe indicar el motivo de la anulación');
    }

    return this.prisma.$transaction(async (tx) => {

        const enrollment = await tx.clientService.findUnique({
            where: { id },
            include: { payments: true },
        });

        if (!enrollment) {
            throw new NotFoundException('Inscripción no encontrada');
        }

        if (enrollment.status === 'CANCELLED') {
            throw new BadRequestException('Esta inscripción ya fue anulada');
        }

        if (cancelledByRole !== 'ADMIN') {

            const registeredByEmployee = enrollment.payments.some(
                p => p.userId === cancelledById,
            );

            if (!registeredByEmployee) {
                throw new ForbiddenException(
                    'Solo puede anular inscripciones que usted registró, o contactar al administrador',
                );
            }

            if (!isSameDay(enrollment.createdAt)) {
                throw new ForbiddenException(
                    'Solo puede anular inscripciones del día de hoy, o contactar al administrador',
                );
            }
        }

        // Se "reclama" la anulación de forma atómica: si otra petición
        // simultánea ya la anuló, esta no encuentra filas y se rechaza,
        // evitando reversos de caja duplicados.
        const claimed = await tx.clientService.updateMany({
            where: { id, status: { not: 'CANCELLED' } },
            data: {
                status: 'CANCELLED',
                cancelReason: reason,
                cancelledById,
                cancelledAt: new Date(),
            },
        });

        if (claimed.count === 0) {
            throw new BadRequestException('Esta inscripción ya fue anulada');
        }

        for (const payment of enrollment.payments) {

            await this.cashService.registerExpense({
                concept: `Anulación Inscripción ${enrollment.membershipCode} - ${reason}`,
                amount: Number(payment.amount),
                paymentMethod: payment.paymentMethod,
                referenceType: 'MEMBERSHIP_PAYMENT_REVERSAL',
                referenceId: enrollment.id,
                createdById: cancelledById,
            }, tx);

        }

        return tx.clientService.findUnique({
            where: { id },
            include: {
                client: true,
                service: true,
                promotion: true,
                payments: true,
            },
        });

    });

}
}