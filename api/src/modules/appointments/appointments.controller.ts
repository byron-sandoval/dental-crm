import { ChatBookingService, ChatBookingDto } from './chat-booking.service';
import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { AuthenticatedUser } from '../auth/auth.service';
import { Permissions } from '../auth/permissions.decorator';
import { AppointmentsService } from './appointments.service';
import { AppointmentSlotsService } from './appointment-slots.service';
import {
  AppointmentStatusDto,
  AvailabilityDto,
  CancelAppointmentDto,
  CreateAppointmentDto,
  ListAppointmentsDto,
  RescheduleAppointmentDto,
} from './dto/appointments.dto';
import {
  AppointmentResponseDto,
  AppointmentsPageDto,
  AppointmentHistoryDto,
  AvailabilityResponseDto,
} from './dto/appointment-response.dto';

type UserRequest = { user: AuthenticatedUser };

@ApiTags('Citas')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Token ausente, inválido o vencido.' })
@ApiForbiddenResponse({ description: 'Usuario inactivo o sin permiso.' })
@ApiServiceUnavailableResponse({
  description: 'No se pudo contactar con Auth0.',
})
@ApiBadRequestResponse({ description: 'Datos o parámetros inválidos.' })
@ApiNotFoundResponse({
  description: 'Cita, paciente o prestación no disponible.',
})
@Controller('appointments')
export class AppointmentsController {
  constructor(
    private readonly appointments: AppointmentsService,
    private readonly bookings: ChatBookingService,
    private readonly slots: AppointmentSlotsService,
  ) {}

  @Get()
  @Permissions(['read:appointments'])
  @ApiOperation({
    summary: 'Consultar la agenda por intervalo, paciente, odontólogo o estado',
    description:
      'Requiere read:appointments. Para ver citas de otros odontólogos también se requiere read:all-appointments. Incluye estados históricos.',
  })
  @ApiOkResponse({ type: AppointmentsPageDto })
  list(@Req() req: UserRequest, @Query() query: ListAppointmentsDto) {
    return this.appointments.list(query, req.user);
  }

  @Get('availability')
  @Permissions(['read:appointments'])
  @ApiOperation({
    summary: 'Comprobar una hora de inicio para un servicio',
    description:
      'Requiere read:appointments. Evalúa la agenda del odontólogo sin reservar. Al crear la cita también se comprueba al paciente. Las fechas de respuesta se expresan en UTC.',
  })
  @ApiOkResponse({ type: AvailabilityResponseDto })
  check(@Req() req: UserRequest, @Query() query: AvailabilityDto) {
    return this.appointments.check(query, req.user);
  }

  @Get(':id/reschedule-times')
  @Permissions(['read:appointments', 'reschedule:appointments'])
  @ApiOperation({
    summary: 'Consultar horas libres para reprogramar con el mismo odontólogo',
  })
  @ApiOkResponse({ type: [String] })
  async rescheduleTimes(
    @Req() req: UserRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('fecha') date: string,
  ) {
    const current = await this.appointments.get(id, req.user);
    if (current.estado !== 'CONFIRMADA' && current.estado !== 'PENDIENTE')
      return [];
    return this.slots.rescheduleTimes(current, date);
  }

  @Get('from-chat/:id')
  @Permissions([
    'read:conversations',
    'update:conversations',
    'read:patients',
    'create:appointments',
  ])
  @ApiOperation({
    summary:
      'Consultar la solicitud de WhatsApp y su disponibilidad sin reservar',
  })
  @ApiOkResponse({ type: ChatBookingDto })
  fromChat(@Req() req: UserRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.bookings.suggest(id, req.user);
  }

  @Get(':id')
  @Permissions(['read:appointments'])
  @ApiOperation({
    summary: 'Consultar una cita',
    description:
      'Requiere read:appointments y para citas ajenas read:all-appointments.',
  })
  @ApiOkResponse({ type: AppointmentResponseDto })
  get(@Req() req: UserRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.appointments.get(id, req.user);
  }

  @Get(':id/history')
  @Permissions(['read:appointments'])
  @ApiOperation({
    summary: 'Consultar el historial de estados',
    description:
      'Requiere read:appointments y para citas ajenas read:all-appointments.',
  })
  @ApiOkResponse({ type: [AppointmentHistoryDto] })
  history(@Req() req: UserRequest, @Param('id', ParseUUIDPipe) id: string) {
    return this.appointments.history(id, req.user);
  }

  @Post()
  @Permissions(['create:appointments'])
  @ApiOperation({
    summary: 'Reservar una cita pendiente',
    description:
      'Requiere create:appointments y para reservar con otros odontólogos read:all-appointments. El servicio determina la duración. Indicá una hora de inicio con segundos en cero y zona horaria.',
  })
  @ApiCreatedResponse({ type: AppointmentResponseDto })
  @ApiConflictResponse({
    description: 'Intervalo no disponible o fuera de las reglas de reserva.',
  })
  create(@Req() req: UserRequest, @Body() input: CreateAppointmentDto) {
    return this.appointments.create(input, req.user);
  }

  @Patch(':id/status')
  @Permissions(['update:appointments'])
  @ApiOperation({
    summary: 'Confirmar, registrar llegada, atención, finalización o ausencia',
    description:
      'Requiere update:appointments. El flujo habitual es PENDIENTE, CONFIRMADA, EN_ATENCION y COMPLETADA. El inicio directo registra la llegada el día de la cita. EN_ESPERA sigue disponible para registrar la llegada por separado.',
  })
  @ApiOkResponse({ type: AppointmentResponseDto })
  @ApiConflictResponse({
    description: 'Cambio de estado no permitido o cita modificada.',
  })
  status(
    @Req() req: UserRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: AppointmentStatusDto,
  ) {
    return this.appointments.status(id, input, req.user);
  }

  @Patch(':id/cancel')
  @Permissions(['cancel:appointments'])
  @ApiOperation({
    summary: 'Cancelar una cita y liberar el horario',
    description:
      'Requiere cancel:appointments. Conserva la cita y registra el motivo.',
  })
  @ApiOkResponse({ type: AppointmentResponseDto })
  @ApiConflictResponse({ description: 'La cita ya no admite cancelación.' })
  cancel(
    @Req() req: UserRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: CancelAppointmentDto,
  ) {
    return this.appointments.cancel(id, input.motivo, req.user);
  }

  @Patch(':id/reschedule')
  @Permissions(['reschedule:appointments'])
  @ApiOperation({
    summary: 'Reprogramar y devolver la nueva cita pendiente',
    description:
      'Requiere reschedule:appointments. Preserva paciente y servicio. La nueva cita queda vinculada a la anterior.',
  })
  @ApiOkResponse({ type: AppointmentResponseDto })
  @ApiConflictResponse({
    description: 'Estado o intervalo incompatible con la reprogramación.',
  })
  reschedule(
    @Req() req: UserRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: RescheduleAppointmentDto,
  ) {
    return this.appointments.reschedule(id, input, req.user);
  }
}
