import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { setupApp } from './app.setup';
import { getConfig } from './common/config';
import { setupSwagger } from './swagger';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  setupApp(app);
  setupSwagger(app);
  app.enableShutdownHooks();
  await app.listen(getConfig().port);
  console.log(`API running on http://localhost:${getConfig().port}`);
  console.log(`Swagger UI on http://localhost:${getConfig().port}/docs`);
}
bootstrap();
