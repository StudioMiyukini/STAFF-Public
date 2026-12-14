/*
 * @id     cmscore.api_client
 * @do     definir_api_error
 * @role   orchestration
 * @layer  ui
 * @human  client — module « client ».
 */
import { lireErreurZod, traduireIssues } from '@shared/saisie';

/** Erreur d'API : `message` toujours lisible (jamais le JSON brut d'une erreur zod), `champs` = message par champ du formulaire. */
export class ApiError extends Error {
  status: number;
  detail: unknown;
  champs: Record<string, string>;
  constructor(status: number, message: string, detail?: unknown, champs: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.detail = detail;
    this.champs = champs;
  }
}

/** Message et champs lisibles à partir du corps d'une réponse en erreur (formats Staff, socle, ou issues zod brutes). */
export function erreurLisible(body: any, repli: string): { message: string; champs: Record<string, string> } {
  if (Array.isArray(body)) return traduireIssues(body);
  if (body && typeof body === 'object') {
    const brut = typeof body.error === 'string' ? body.error : typeof body.message === 'string' ? body.message : '';
    const z = lireErreurZod(brut);
    if (z) return z;
    const champs: Record<string, string> = { ...(body.champs ?? {}) };
    if (!Object.keys(champs).length && body.fields && typeof body.fields === 'object') {
      for (const [k, v] of Object.entries(body.fields)) if (Array.isArray(v) && v.length) champs[k] = String(v[0]);
    }
    return { message: brut || repli, champs };
  }
  if (typeof body === 'string' && body.trim()) return lireErreurZod(body) ?? { message: body.slice(0, 300), champs: {} };
  return { message: repli, champs: {} };
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { ...(options.headers as Record<string, string> || {}) };
  if (options.body && typeof options.body === 'string') {
    headers['Content-Type'] = headers['Content-Type'] || 'application/json';
  }
  const res = await fetch(path, { credentials: 'include', ...options, headers });
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let body: any = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/api/auth/')) {
      window.dispatchEvent(new CustomEvent('cms:unauthorized'));
    }
    const { message, champs } = erreurLisible(body, res.statusText || `Erreur ${res.status}`);
    throw new ApiError(res.status, message, body, champs);
  }
  return body as T;
}

export const apiGet = <T>(path: string) => api<T>(path);
export const apiPost = <T>(path: string, data?: unknown) => api<T>(path, { method: 'POST', body: data === undefined ? undefined : JSON.stringify(data) });
export const apiPut = <T>(path: string, data?: unknown) => api<T>(path, { method: 'PUT', body: data === undefined ? undefined : JSON.stringify(data) });
export const apiDelete = <T>(path: string) => api<T>(path, { method: 'DELETE' });
