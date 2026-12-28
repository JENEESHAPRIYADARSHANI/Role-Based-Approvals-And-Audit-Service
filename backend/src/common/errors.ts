import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';

// Every business error carries a stable "code" so the UI and tests do not depend on the wording.
export const forbidden = (code: string, message: string) => new ForbiddenException({ statusCode: 403, code, message });
export const conflict = (code: string, message: string) => new ConflictException({ statusCode: 409, code, message });
export const notFound = (message: string) => new NotFoundException({ statusCode: 404, code: 'NOT_FOUND', message });
