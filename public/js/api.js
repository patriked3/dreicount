import { t } from './i18n/index.js';

export async function api(method, path, body) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error(t('err_offline'));
  }
  if (res.status === 401) {
    location.href = `/login${location.hash}`;
    throw new Error(t('err_not_auth'));
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || t('err_generic'));
  return data;
}
