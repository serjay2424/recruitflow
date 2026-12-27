import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  if (process.env.NODE_ENV === 'production') {
    const { DATABASE_URL, JWT_SECRET, FRONTEND_ORIGIN } = process.env;
    if (!DATABASE_URL || !JWT_SECRET || JWT_SECRET.length < 32 || !FRONTEND_ORIGIN ||
        !FRONTEND_ORIGIN.startsWith('https://') || new URL(FRONTEND_ORIGIN).origin !== FRONTEND_ORIGIN) {
      throw new Error('Set DATABASE_URL, JWT_SECRET and a canonical HTTPS FRONTEND_ORIGIN');
    }
  }
  const app = await NestFactory.create(AppModule);
  app.getHttpAdapter().getInstance().disable('x-powered-by');
  app.use((_req: import('express').Request, res: import('express').Response, next: import('express').NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });
  app.enableCors({
    origin: process.env.FRONTEND_ORIGIN || 'http://localhost:3000',
    credentials: true,
  });
  app.enableShutdownHooks();
  app.setGlobalPrefix('api');
  await app.listen(process.env.PORT ?? 3001, process.env.HOST || '127.0.0.1');
}

void bootstrap();
