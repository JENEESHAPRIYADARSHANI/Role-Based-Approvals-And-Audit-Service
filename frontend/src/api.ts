export type Role = 'REQUESTER' | 'APPROVER' | 'ADMIN';
export type State = 'PENDING_STAGE_1' | 'PENDING_STAGE_2' | 'APPROVED' | 'REJECTED';

export interface User { id: number; name: string; email: string; role: Role }
export interface ApprovalRequest {
  id: number; reference: string; category: 'EXPENSE' | 'ACCESS'; amount: number; reason: string; state: State;
  currentStage: number; requiredStages: number; version: number; submittedAt: string; requesterName: string;
  assignedApprovers: string[]; rejectionReason: string | null;
}
export interface AuditEvent {
  id: number; requestId: number; reference: string; actorName: string; actorRole: Role;
  action: 'SUBMITTED' | 'APPROVED' | 'REJECTED'; previousState: State | null; newState: State; timestamp: string;
}
export interface Page<T> { items: T[]; total: number; page: number; pageSize: number }

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) { super(message); }
}

// sessionStorage belongs to one tab, so two demo users can be logged in side by side in two tabs.
const KEY = 'token';
export const session = {
  get: () => sessionStorage.getItem(KEY),
  set: (token: string) => sessionStorage.setItem(KEY, token),
  clear: () => sessionStorage.removeItem(KEY),
};

export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const token = session.get();
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'NETWORK', 'Cannot reach the server. Check that it is running, then try again.');
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const message = data?.message ?? 'Something went wrong on the server. Nothing was saved. Please try again.';
    if (response.status === 401 && token) window.dispatchEvent(new Event('session-expired'));
    throw new ApiError(response.status, data?.code ?? 'SERVER_ERROR',
      response.status >= 500 ? 'Something went wrong on the server. Nothing was saved. Please try again.'
        : Array.isArray(message) ? message.join('. ') : message);
  }
  return data as T;
}
