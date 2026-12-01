import type { AccountRequest, DirectoryData, User } from './types';

type Constructor<T = object> = new (...args: any[]) => T;

class ApiBase {
  protected get csrf() { return document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? ''; }
}

// Mixin de TypeScript: comparte el manejo de JSON, CSRF y errores entre clientes de API.
function WithJsonRequests<TBase extends Constructor<ApiBase>>(Base: TBase) {
  return class extends Base {
    constructor(...args: any[]) { super(...args); }
    protected async json<T>(url: string, method = 'GET', body?: object): Promise<T> {
      const response = await fetch(url, {
        method,
        credentials: 'same-origin',
        headers: { 'Accept': 'application/json', 'Content-Type': 'application/json', 'X-CSRF-TOKEN': this.csrf },
        body: body ? JSON.stringify(body) : undefined
      });
      const result = await response.json().catch(() => ({ message: 'No se pudo leer la respuesta.' }));
      if (!response.ok) {
        const firstError = Object.values(result.errors ?? {})[0] as string[] | undefined;
        throw new Error(firstError?.[0] ?? result.message ?? 'La operación falló.');
      }
      if (result.csrf_token) {
        document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.setAttribute('content', result.csrf_token);
      }
      return result as T;
    }
  };
}

export class DirectoryApi extends WithJsonRequests(ApiBase) {
  data() { return this.json<DirectoryData>('/api/data'); }
  login(username: string, password: string) { return this.json<{ user: User }>('/api/login', 'POST', { username, password }); }
  setup(username: string, password: string, setup_token: string) { return this.json<{ user: User }>('/api/setup', 'POST', { username, password, password_confirmation: password, setup_token }); }
  recover(recovery_token: string, password: string) { return this.json<{ message: string }>('/api/recover', 'POST', { recovery_token, password, password_confirmation: password }); }
  logout() { return this.json<{ message: string }>('/api/logout', 'POST'); }
  credentials(current_password: string, password: string) { return this.json<{ message: string }>('/api/credentials', 'POST', { current_password, password, password_confirmation: password }); }
  mine() { return this.json<AccountRequest[]>('/api/requests/mine'); }
  request(body: object) { return this.json<{ message: string }>('/api/requests', 'POST', body); }
}

export class AdminApi extends WithJsonRequests(ApiBase) {
  saveAccount(body: object, username?: string) { return this.json<{ message: string }>(username ? `/api/admin/accounts/${encodeURIComponent(username)}` : '/api/admin/accounts', username ? 'PUT' : 'POST', body); }
  deleteAccount(username: string) { return this.json<{ message: string }>(`/api/admin/accounts/${encodeURIComponent(username)}`, 'DELETE'); }
  requests() { return this.json<AccountRequest[]>('/api/admin/requests'); }
  approve(id: number) { return this.json<{ message: string }>(`/api/admin/requests/${id}/approve`, 'POST'); }
  reject(id: number, decision_note: string) { return this.json<{ message: string }>(`/api/admin/requests/${id}/reject`, 'POST', { decision_note }); }
  users() { return this.json<User[]>('/api/admin/users'); }
  createUser(username: string, password: string) { return this.json<{ message: string }>('/api/admin/users', 'POST', { username, password }); }
  resetUser(username: string, password: string) { return this.json<{ message: string }>(`/api/admin/users/${encodeURIComponent(username)}/reset`, 'POST', { password }); }
}
