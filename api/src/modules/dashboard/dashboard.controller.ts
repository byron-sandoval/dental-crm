import { Controller, Get, Query, Req } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/auth.service';
import { Permissions } from '../auth/permissions.decorator';
import { DashboardService } from './dashboard.service';
import { DashboardQueryDto, DashboardResponseDto } from './dto/dashboard.dto';

@ApiTags('Dashboard')
@ApiBearerAuth()
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('notifications')
  @Permissions(['read:dashboard'])
  @ApiOperation({
    summary:
      'Consultar citas pendientes de hoy y próximos días, y chats en espera',
  })
  notifications(@Req() req: { user: AuthenticatedUser }) {
    return this.dashboard.notifications(req.user);
  }

  @Get()
  @Permissions(['read:dashboard'])
  @ApiOperation({
    summary: 'Consultar el resumen de la clínica',
    description:
      'Requiere read:dashboard. Cuenta citas por fecha local de inicio, incluyendo todos los estados. El filtro de odontólogo solo afecta a las citas y sus estadísticas. Los contadores actuales de la clínica y los servicios dependen de los permisos de lectura.',
  })
  @ApiOkResponse({ type: DashboardResponseDto })
  @ApiBadRequestResponse({
    description: 'Fecha, período o identificador inválido.',
  })
  @ApiUnauthorizedResponse({
    description: 'Token ausente, inválido o vencido.',
  })
  @ApiForbiddenResponse({ description: 'Usuario inactivo o sin permiso.' })
  @ApiConflictResponse({ description: 'Clínica sin configurar.' })
  @ApiNotFoundResponse({ description: 'Odontólogo no encontrado.' })
  get(
    @Query() query: DashboardQueryDto,
    @Req() req: { user: AuthenticatedUser },
  ) {
    return this.dashboard.summary(query, req.user.permissions);
  }
}
