import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { IsString } from 'class-validator';
import { configureHttp } from './http';

class ProfileDto {
  @IsString()
  name!: string;
}

describe('configureHttp', () => {
  const metadata = { type: 'body', metatype: ProfileDto } as const;
  const app = { setGlobalPrefix: jest.fn(), useGlobalPipes: jest.fn() };
  configureHttp(app);
  const pipe: ValidationPipe = app.useGlobalPipes.mock.calls[0][0];

  it('sets the global API prefix', () => {
    expect(app.setGlobalPrefix).toHaveBeenCalledWith('api/v1');
  });

  it('transforms valid input into the declared DTO', async () => {
    await expect(
      pipe.transform({ name: 'Ana' }, metadata),
    ).resolves.toBeInstanceOf(ProfileDto);
  });

  it.each([{}, { name: 42 }, { name: 'Ana', role: 'ADMIN' }])(
    'rejects invalid input %j',
    async (body) => {
      await expect(pipe.transform(body, metadata)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    },
  );
});
