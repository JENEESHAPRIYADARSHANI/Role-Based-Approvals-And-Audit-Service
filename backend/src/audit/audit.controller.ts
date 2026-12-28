import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decorators';
import { AuditQuery } from './audit.dto';
import { AuditService } from './audit.service';

/** Read-only on purpose: there is no POST, PATCH or DELETE here. */
@ApiTags('audit (admin)')
@Controller('audit')
@Roles('ADMIN')
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  search(@Query() query: AuditQuery) {
    return this.audit.search(query);
  }
}
