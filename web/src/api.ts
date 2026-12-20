// 星次元 · API 客户端
export async function api(path: string, opts: any = {}) {
  const { method = 'GET', body, form } = opts;
  const init: RequestInit = { method, headers: {} };
  if (form) {
    init.body = form;
  } else if (body !== undefined) {
    (init.headers as any)['Content-Type'] = 'application/json';
    init.body = JSON.stringify(body);
  }
  let res: Response;
  try {
    res = await fetch(`/api${path}`, init);
  } catch (e: any) {
    throw new Error('无法连接到服务，请确认后端已启动。');
  }
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text.slice(0, 200) };
  }
  if (!res.ok) {
    throw new Error(data?.error || `请求失败（${res.status}）`);
  }
  return data;
}

export const get = (path: string) => api(path);
export const post = (path: string, body?: any) => api(path, { method: 'POST', body: body ?? {} });
export const put = (path: string, body?: any) => api(path, { method: 'PUT', body: body ?? {} });
export const patch = (path: string, body?: any) => api(path, { method: 'PATCH', body: body ?? {} });
export const del = (path: string) => api(path, { method: 'DELETE' });

export function uploadFiles(files: File[], tags = '') {
  const fd = new FormData();
  files.forEach((f) => fd.append('files', f));
  if (tags) fd.append('tags', tags);
  return api('/assets', { method: 'POST', form: fd });
}

export function uploadSingle(path: string, file: File) {
  const fd = new FormData();
  fd.append('file', file);
  return api(path, { method: 'POST', form: fd });
}
