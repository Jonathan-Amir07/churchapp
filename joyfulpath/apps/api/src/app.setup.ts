import { INestApplication, ValidationPipe } from '@nestjs/common';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';
import { NullToEmptyInterceptor } from './common/interceptors/null-to-empty.interceptor';

/** Global pipes, filters and prefix. Shared by main.ts and the e2e tests. */
export function configureApp(app: INestApplication) {
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // strip every property that is not declared in the DTO
      transform: true,
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalInterceptors(new NullToEmptyInterceptor());
  app.setGlobalPrefix('api');
}
