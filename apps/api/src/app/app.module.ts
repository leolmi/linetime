import { Controller, Get, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './auth/auth.controller';
import { AuthGuard, Public } from './auth/auth.guard';
import { CatalogController } from './catalog.controller';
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
  controllers: [HealthController, AuthController, CatalogController],
  providers: [DbService, { provide: APP_GUARD, useClass: AuthGuard }],
})
export class AppModule {}
