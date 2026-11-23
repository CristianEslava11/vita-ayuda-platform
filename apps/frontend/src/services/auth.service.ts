import { requestJson } from './api';
import type { UserRoleName } from '@vita-ayuda/shared';
export interface MeResponse { id: string; email: string; fullName: string; roleName: UserRoleName; isActive: boolean; }
export const authService = {
  login: (email: string, password: string) => requestJson<{ user: MeResponse }>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  getMe: () => requestJson<MeResponse>('/auth/me'),
  logout: () => requestJson<{ message: string }>('/auth/logout', { method: 'POST' }),
};
