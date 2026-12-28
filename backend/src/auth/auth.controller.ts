import { Body, Controller, Get, HttpCode, Post, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ApiProperty, ApiTags } from '@nestjs/swagger';
import { compare, hashSync } from 'bcryptjs';
import { IsEmail, IsString, MaxLength } from 'class-validator';
import { CurrentUser } from '../common/types';
import { UsersService } from '../users/users.service';
import { Public, User } from './decorators';

class LoginDto {
  @ApiProperty({ example: 'requester@demo.test', description: 'Also admin@demo.test, approver1@demo.test, approver2@demo.test' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'Demo@1234' })
  @IsString() @MaxLength(72)
  password: string;
}

const DUMMY_HASH = hashSync('no-such-user', 10);

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly users: UsersService,
    private readonly jwt: JwtService,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(@Body() body: LoginDto) {
    const user = await this.users.findByEmail(body.email);
    // Unknown emails are compared with a dummy hash, so both failures look and take the same.
    const matches = await compare(body.password, user ? await this.users.passwordHash(user.id) : DUMMY_HASH);
    if (!user || !matches) {
      throw new UnauthorizedException({ statusCode: 401, code: 'BAD_CREDENTIALS', message: 'Email or password is wrong.' });
    }
    return { token: await this.jwt.signAsync({ sub: user.id }), user };
  }

  @Get('me')
  me(@User() user: CurrentUser) {
    return user;
  }
}
