import { Controller, Get, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/auth.service';
import { Permissions } from '../auth/permissions.decorator';
import { ListRemindersDto } from './dto/list-reminders.dto';
import { ReminderHistory } from './reminder-history';

@ApiTags('Recordatorios')
@ApiBearerAuth()
@Controller('reminders')
export class RemindersController {
  constructor(private readonly history: ReminderHistory) {}

  @Get()
  @Permissions(['read:dashboard', 'read:appointments', 'read:patients'])
  @ApiOperation({
    summary:
      'Consultar recordatorios de WhatsApp por fecha de envío y paciente',
  })
  list(
    @Query() query: ListRemindersDto,
    @Req() req: { user: AuthenticatedUser },
  ) {
    return this.history.list(query, req.user);
  }
}
