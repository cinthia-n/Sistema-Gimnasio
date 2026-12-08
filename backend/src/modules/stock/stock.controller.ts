import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { UserRole } from '@prisma/client';

import { StockService } from './stock.service';

import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';

@Controller('stock')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class StockController {
  constructor(private readonly stockService: StockService) {}

  // GET /stock/movements?productId=1&date=2026-11-23
  @Get('movements')
  movements(
    @Query('productId') productId?: string,
    @Query('date') date?: string,
    @Query('limit') limit?: string,
  ) {
    return this.stockService.findMovements({
      productId: productId ? Number(productId) : undefined,
      date,
      limit: limit ? Number(limit) : undefined,
    });
  }

  // GET /stock/daily-report?date=2026-11-23
  @Get('daily-report')
  dailyReport(@Query('date') date?: string) {
    return this.stockService.dailyReport(date);
  }
}
