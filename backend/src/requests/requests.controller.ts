import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Roles, User } from '../auth/decorators';
import { CurrentUser } from '../common/types';
import { IdPipe } from '../common/validation';
import { DecideDto, RequestQuery, SubmitRequestDto } from './requests.dto';
import { RequestsService } from './requests.service';

@ApiTags('requests')
@Controller()
export class RequestsController {
  constructor(private readonly requests: RequestsService) {}

  @Post('requests')
  @Roles('REQUESTER')
  submit(@User() user: CurrentUser, @Body() body: SubmitRequestDto) {
    return this.requests.submit(user, body);
  }

  @Get('requests')
  @Roles('ADMIN')
  search(@Query() query: RequestQuery) {
    return this.requests.search(query);
  }

  @Get('requests/mine')
  @Roles('REQUESTER')
  mine(@User() user: CurrentUser) {
    return this.requests.mine(user);
  }

  @Get('requests/:id')
  findOne(@User() user: CurrentUser, @Param('id', IdPipe) id: number) {
    return this.requests.findOne(user, id);
  }

  @Get('requests/:id/history')
  history(@User() user: CurrentUser, @Param('id', IdPipe) id: number) {
    return this.requests.history(user, id);
  }

  // No @Roles here: the service checks self-approval first, then the role.
  @Post('requests/:id/decisions')
  decide(@User() user: CurrentUser, @Param('id', IdPipe) id: number, @Body() body: DecideDto) {
    return this.requests.decide(user, id, body);
  }

  @Get('approvals/inbox')
  @Roles('APPROVER')
  inbox(@User() user: CurrentUser) {
    return this.requests.inbox(user);
  }
}
