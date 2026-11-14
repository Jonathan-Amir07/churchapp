import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { PriestsService } from './priests.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/roles.decorator';

/** Supervision endpoints for the priest (also available to admin). */
@Controller('priests')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin', 'priest')
export class PriestsController {
  constructor(private readonly priestsService: PriestsService) {}

  @Get('families')
  getFamilies(@Query('search') search?: string) {
    return this.priestsService.getFamilies(search);
  }
}
