import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { Role } from '../common/types';

/** Marks a route that works without logging in. */
export const Public = () => SetMetadata('public', true);

/** Lists the roles that may call a route. */
export const Roles = (...roles: Role[]) => SetMetadata('roles', roles);

/** Gives a controller method the logged-in user. */
export const User = createParamDecorator((_: unknown, context: ExecutionContext) => context.switchToHttp().getRequest().user);
