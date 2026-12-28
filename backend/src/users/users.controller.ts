import { Body, Controller, Get, Param, Patch } from '@nestjs/common';
import { ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { Roles, User } from '../auth/decorators';
import { CurrentUser, Role, ROLES } from '../common/types';
import { IdPipe } from '../common/validation';
import { UsersService } from './users.service';

class ChangeRoleDto {
  @ApiProperty({ enum: ROLES, example: 'APPROVER' })
  @IsIn(ROLES)
  role: Role;
}

@ApiTags('users (admin)')
@Controller('users')
@Roles('ADMIN')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  list() {
    return this.users.list();
  }

  @Patch(':id/role')
  changeRole(@User() admin: CurrentUser, @Param('id', IdPipe) id: number, @Body() body: ChangeRoleDto) {
    return this.users.changeRole(admin, id, body.role);
  }
}
