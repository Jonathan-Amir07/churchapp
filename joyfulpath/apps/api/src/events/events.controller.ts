import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { EventsService } from './events.service';
import { CreateEventDto, UpdateEventDto } from './dto/create-event.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { CurrentUser } from '../common/auth-user';
import type { AuthUser } from '../common/auth-user';

/** Events are managed by admin / priest and visible to everyone. */
@Controller('events')
@UseGuards(JwtAuthGuard, RolesGuard)
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Roles('admin', 'priest')
  @Post()
  create(@Body() dto: CreateEventDto) {
    return this.eventsService.create(dto);
  }

  @Get()
  findAll(@CurrentUser() user: AuthUser) {
    return this.eventsService.findAll(user);
  }

  @Roles('admin', 'priest')
  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateEventDto) {
    return this.eventsService.update(id, dto);
  }

  @Roles('admin', 'priest')
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.eventsService.remove(id);
  }

  @Post(':id/rsvp')
  rsvp(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.eventsService.rsvp(id, user.userId);
  }

  @Delete(':id/rsvp')
  cancelRsvp(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.eventsService.cancelRsvp(id, user.userId);
  }
}
