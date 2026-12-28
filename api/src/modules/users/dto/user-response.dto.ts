import { ApiProperty } from '@nestjs/swagger';

export class UserResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  nombres!: string;

  @ApiProperty()
  apellidos!: string;

  @ApiProperty({ format: 'email' })
  correo!: string;

  @ApiProperty({ type: String, nullable: true })
  telefono!: string | null;

  @ApiProperty()
  activo!: boolean;

  @ApiProperty({ type: String, format: 'date-time' })
  creado_en!: Date;

  @ApiProperty({ type: String, format: 'date-time' })
  actualizado_en!: Date;
}

export class CreatedUserDto extends UserResponseDto {
  @ApiProperty({
    description:
      'Auth0 aceptó la solicitud del correo para establecer la contraseña.',
  })
  enlace_solicitado!: boolean;
}

export class UsersPageDto {
  @ApiProperty({ type: [UserResponseDto] })
  data!: UserResponseDto[];

  @ApiProperty({ type: 'integer' })
  total!: number;

  @ApiProperty({ type: 'integer' })
  page!: number;

  @ApiProperty({ type: 'integer' })
  limit!: number;
}
