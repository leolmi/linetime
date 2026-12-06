import { Controller, Get, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './auth/auth.controller';
import { AuthGuard, Public } from './auth/auth.guard';
import { MailService } from './auth/mail.service';
import { AccessoriesController, FinishedProductsController, ProductsController } from './catalog.controllers';
import { DbService } from './db.service';

@Controller('health')
export class HealthController {
  @Public()
  @Get()
  health() {
    return { ok: true };
  }
}

@Module({
  controllers: [
    HealthController,
    AuthController,
    ProductsController,
    AccessoriesController,
    FinishedProductsController,
  ],
  providers: [DbService, MailService, { provide: APP_GUARD, useClass: AuthGuard }],
})
export class AppModule {}
