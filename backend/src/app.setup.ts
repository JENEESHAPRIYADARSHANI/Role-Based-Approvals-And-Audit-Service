import { BadRequestException, INestApplication, ValidationPipe } from '@nestjs/common';
import helmet from 'helmet';

/** Shared by main.ts and the tests, so the tests run the same app as production. */
export function setupApp(app: INestApplication): void {
  app.use(helmet());
  app.useGlobalPipes(
    new ValidationPipe({
      transform: true,
      whitelist: true,
      forbidNonWhitelisted: true, // refuses unknown fields such as "state": "APPROVED"
      exceptionFactory: (errors) =>
        new BadRequestException({
          statusCode: 400,
          code: 'VALIDATION_FAILED',
          message: errors.flatMap((e) => Object.values(e.constraints ?? {})),
        }),
    }),
  );
}
