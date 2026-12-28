import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { forbidden } from '../common/errors';
import { Role } from '../common/types';
import { UsersService } from '../users/users.service';

/** Runs before every route: first "who are you?" (401), then "are you allowed?" (403). */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly users: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>('public', targets)) return true;

    const request = context.switchToHttp().getRequest();
    const [type, token] = (request.headers.authorization ?? '').split(' ');
    const payload = type === 'Bearer' && token ? await this.jwt.verifyAsync(token).catch(() => null) : null;

    // The role comes from the database, not the token, so a role change works immediately.
    const user = payload ? await this.users.findById(payload.sub) : undefined;
    if (!user) throw new UnauthorizedException({ statusCode: 401, code: 'NOT_LOGGED_IN', message: 'Please log in.' });
    request.user = user;

    const allowed = this.reflector.getAllAndOverride<Role[]>('roles', targets);
    if (allowed && !allowed.includes(user.role)) {
      throw forbidden('ROLE_NOT_ALLOWED', `This action is not available to the ${user.role} role.`);
    }
    return true;
  }
}
