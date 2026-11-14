import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ConfigService);
  const isProduction = config.get('NODE_ENV') === 'production';

  // Behind a reverse proxy in production: needed for correct client IPs
  // (rate limiting) and secure cookies.
  if (isProduction) app.set('trust proxy', 1);

  app.use(helmet());

  app.enableCors({
    origin: config
      .get<string>('CORS_ORIGINS', 'http://localhost:3000')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
    credentials: true,
  });

  configureApp(app);

  // API documentation is a development aid; it is not exposed in production.
  if (!isProduction) {
    const swagger = new DocumentBuilder()
      .setTitle('Nwesl w Nwasl ll Sama API')
      .setDescription('Sunday School platform backend API')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup(
      'api/docs',
      app,
      SwaggerModule.createDocument(app, swagger),
    );
  }

  await app.listen(config.get<number>('PORT', 3001));
}
void bootstrap();
