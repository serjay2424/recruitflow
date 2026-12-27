import { Module } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

if (existsSync('.env')) process.loadEnvFile('.env');

@Module({
  imports: process.env.DATABASE_URL && process.env.JWT_SECRET
    ? [import('./accounts.module.js').then(m => ({ module: m.AccountsModule }))]
    : [],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
