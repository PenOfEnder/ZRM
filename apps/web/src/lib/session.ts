import { writable } from 'svelte/store';
import { api } from './api';

export type Role = 'admin' | 'teacher' | 'student';
export type User = { id: string; name: string; email: string; role: Role };
export const session = writable<User | null>(null);
export const sessionReady = writable(false);

export async function refreshSession() {
  try {
    const { user } = await api<{ user: User | null }>('/api/auth/me');
    session.set(user);
  } catch { session.set(null); }
  sessionReady.set(true);
}
