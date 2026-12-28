export const ROLES = ['REQUESTER', 'APPROVER', 'ADMIN'] as const;
export type Role = (typeof ROLES)[number];

export const CATEGORIES = ['EXPENSE', 'ACCESS'] as const;
export type Category = (typeof CATEGORIES)[number];

export const STATES = ['PENDING_STAGE_1', 'PENDING_STAGE_2', 'APPROVED', 'REJECTED'] as const;
export type RequestState = (typeof STATES)[number];

export type Decision = 'APPROVE' | 'REJECT';

export interface CurrentUser {
  id: number;
  name: string;
  email: string;
  role: Role;
}
