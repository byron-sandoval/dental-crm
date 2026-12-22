import {
  Body,
  Controller,
  Patch,
  UploadedFile,
  UseInterceptors,
  ValidationPipe,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiTags,
  ApiOperation,
  ApiOkResponse,
} from '@nestjs/swagger';
import { Permissions } from '../auth/permissions.decorator';
import {
  StorageService,
  MAX_LOGO,
  type LogoFile,
} from '../storage/storage.service';
import { ClinicService } from './clinic.service';
import { UpdateClinicDto } from './dto/clinic.dto';
import { ClinicResponseDto } from './dto/clinic-response.dto';

@ApiTags('Clínica')
@ApiBearerAuth()
@Controller('clinic')
export class ClinicLogoController {
  constructor(
    private readonly clinic: ClinicService,
    private readonly storage: StorageService,
  ) {}
  @Patch('logo')
  @Permissions(['update:clinic'])
  @ApiOperation({ summary: 'Guardar logotipo y cambios de la clínica' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['logo'],
      properties: {
        logo: { type: 'string', format: 'binary' },
        changes: {
          type: 'string',
          description: 'Campos de la clínica en JSON',
        },
      },
    },
  })
  @ApiOkResponse({ type: ClinicResponseDto })
  @UseInterceptors(
    FileInterceptor('logo', {
      limits: { fileSize: MAX_LOGO + 1, files: 1, fields: 1, fieldSize: 65536 },
    }),
  )
  async update(
    @UploadedFile() file: LogoFile,
    @Body('changes') changes = '{}',
  ) {
    let raw: unknown;
    try {
      raw = JSON.parse(changes);
    } catch {
      throw new BadRequestException('Datos inválidos');
    }
    if (
      !raw ||
      typeof raw !== 'object' ||
      Array.isArray(raw) ||
      'logo_url' in raw
    )
      throw new BadRequestException('Datos de clínica inválidos');
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    });
    const input: UpdateClinicDto = await pipe.transform(raw, {
      type: 'body',
      metatype: UpdateClinicDto,
    });
    const upload = await this.storage.uploadLogo(file);
    try {
      input.logo_url = upload.url;
      return await this.clinic.update(input);
    } catch (error) {
      await upload.rollback();
      throw error;
    }
  }
}
