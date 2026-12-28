import { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

/** Swagger UI at /docs, for trying the API by hand. Only main.ts calls this, not the tests. */
export function setupSwagger(app: INestApplication): void {
  const config = new DocumentBuilder()
    .setTitle('Approval service API')
    .setDescription(
      'To test: run POST /auth/login with a demo account (password Demo@1234), copy the "token" from the response, ' +
        'click Authorize at the top and paste it. Every other call then runs as that user.',
    )
    .addBearerAuth()
    .addSecurityRequirements('bearer')
    .build();
  // helmet's upgrade-insecure-requests would make the browser load the UI's scripts over https, which this dev server lacks.
  app.use('/docs', (_req: unknown, res: { setHeader(name: string, value: string): void }, next: () => void) => {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data:; script-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'self'",
    );
    next();
  });
  SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, config), {
    swaggerOptions: { persistAuthorization: true },
  });
}
