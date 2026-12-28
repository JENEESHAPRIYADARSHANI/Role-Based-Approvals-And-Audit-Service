import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { AuditController } from './audit/audit.controller';
import { AuditService } from './audit/audit.service';
import { AuthController } from './auth/auth.controller';
import { AuthGuard } from './auth/auth.guard';
import { getConfig } from './common/config';
import { DatabaseModule } from './database/database.module';
import { RequestsController } from './requests/requests.controller';
import { RequestsService } from './requests/requests.service';
import { UsersController } from './users/users.controller';
import { UsersService } from './users/users.service';

@Module({
  imports: [
    DatabaseModule,
    JwtModule.registerAsync({
      useFactory: () => ({ secret: getConfig().jwtSecret, signOptions: { expiresIn: '8h' } }),
    }),
  ],
  controllers: [AuthController, UsersController, RequestsController, AuditController],
  providers: [UsersService, RequestsService, AuditService, { provide: APP_GUARD, useClass: AuthGuard }],
})
export class AppModule {}
