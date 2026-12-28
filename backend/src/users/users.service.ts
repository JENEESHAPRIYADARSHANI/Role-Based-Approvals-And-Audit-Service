import { Injectable } from '@nestjs/common';
import { forbidden, notFound } from '../common/errors';
import { CurrentUser, Role } from '../common/types';
import { DatabaseService } from '../database/database.service';

const SELECT_USER = 'SELECT u.id, u.name, u.email, r.name AS role FROM users u JOIN roles r ON r.id = u.role_id';

@Injectable()
export class UsersService {
  constructor(private readonly db: DatabaseService) {}

  async findById(id: number): Promise<CurrentUser | undefined> {
    return (await this.db.query<CurrentUser>(`${SELECT_USER} WHERE u.id = $1`, [id]))[0];
  }

  async findByEmail(email: string): Promise<CurrentUser | undefined> {
    return (await this.db.query<CurrentUser>(`${SELECT_USER} WHERE u.email = $1`, [email.toLowerCase()]))[0];
  }

  async passwordHash(userId: number): Promise<string> {
    return (await this.db.query('SELECT password_hash FROM users WHERE id = $1', [userId]))[0].password_hash;
  }

  list(): Promise<CurrentUser[]> {
    return this.db.query<CurrentUser>(`${SELECT_USER} ORDER BY u.id`);
  }

  async changeRole(admin: CurrentUser, userId: number, role: Role): Promise<CurrentUser> {
    // Stops an admin from locking everyone out by removing their own admin role.
    if (admin.id === userId) throw forbidden('OWN_ROLE', 'You cannot change your own role.');
    await this.db.query('UPDATE users SET role_id = (SELECT id FROM roles WHERE name = $2) WHERE id = $1', [userId, role]);
    const user = await this.findById(userId);
    if (!user) throw notFound('User not found.');
    return user;
  }
}
