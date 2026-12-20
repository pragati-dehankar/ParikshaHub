const ADMIN_KEY_STORAGE = 'parikshahub.adminKey';

export const getAdminKey = () => localStorage.getItem(ADMIN_KEY_STORAGE) || 'dev-admin-key';
export const setAdminKey = (key) =>
  localStorage.setItem(ADMIN_KEY_STORAGE, key || 'dev-admin-key');

async function request(path, options = {}) {
  const res = await fetch(path, options);
  const type = res.headers.get('content-type') || '';
  if (type.includes('application/pdf')) {
    return {
      status: res.status,
      pdf: await res.blob(),
      cardStatus: res.headers.get('x-admit-card-status') || 'READY',
    };
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.message || `Request failed (${res.status})`);
  return body;
}

const jsonHeaders = (admin = false) => ({
  'content-type': 'application/json',
  ...(admin ? { 'x-api-key': getAdminKey() } : {}),
});

export const api = {
  health: () => request('/health'),

  registerApplication: (body) => request('/api/applications', { method: 'POST', body }),
  getApplication: (id) => request(`/api/applications/${encodeURIComponent(id)}`),
  updatePhoto: (id, body) =>
    request(`/api/applications/${encodeURIComponent(id)}/photo`, { method: 'PUT', body }),

  initiatePayment: (applicationId) =>
    request('/api/payments', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ applicationId }),
    }),
  getPayment: (id) => request(`/api/payments/${encodeURIComponent(id)}`),
  sendGatewayCallback: (gatewayTxnId, status = 'SUCCESS') =>
    request('/api/webhooks/gateway', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify({ gatewayTxnId, status }),
    }),

  listCentres: (district) =>
    request(district ? `/api/centres?district=${encodeURIComponent(district)}` : '/api/centres'),
  createCentre: (district, capacity, isAccessible = true) =>
    request('/api/centres', {
      method: 'POST',
      headers: jsonHeaders(true),
      body: JSON.stringify({ district, capacity: Number(capacity), isAccessible }),
    }),
  cancelCentre: (id) =>
    request(`/api/centres/${encodeURIComponent(id)}/cancel`, {
      method: 'POST',
      headers: { 'x-api-key': getAdminKey() },
    }),
  getAllocation: (appId) => request(`/api/allocations/${encodeURIComponent(appId)}`),
  downloadAdmitCard: (appId) => request(`/api/admit-cards/${encodeURIComponent(appId)}`),

  uploadScan: (body) => request('/api/scans', { method: 'POST', body }),
  getScan: (barcode) => request(`/api/scans/${encodeURIComponent(barcode)}`),
  listReviewScans: () => request('/api/scans/review', { headers: { 'x-api-key': getAdminKey() } }),
  resolveScan: (id, shift, answers) =>
    request(`/api/scans/${encodeURIComponent(id)}/resolve`, {
      method: 'POST',
      headers: jsonHeaders(true),
      body: JSON.stringify({ shift, answers }),
    }),

  publishKey: (shift, answers, reason) =>
    request('/api/answer-keys', {
      method: 'POST',
      headers: jsonHeaders(true),
      body: JSON.stringify({ shift, answers, reason: reason || undefined }),
    }),
  getKey: (shift) => request(`/api/answer-keys/${encodeURIComponent(shift)}`),
  normalizeScores: () =>
    request('/api/scores/normalize', { method: 'POST', headers: { 'x-api-key': getAdminKey() } }),
  getScore: (barcode) => request(`/api/scores/${encodeURIComponent(barcode)}`),

  submitObjection: (payload) =>
    request('/api/objections', {
      method: 'POST',
      headers: jsonHeaders(),
      body: JSON.stringify(payload),
    }),
  listObjections: (status) =>
    request(status ? `/api/objections?status=${encodeURIComponent(status)}` : '/api/objections', {
      headers: { 'x-api-key': getAdminKey() },
    }),
  resolveObjection: (id, decision) =>
    request(`/api/objections/${encodeURIComponent(id)}/resolve`, {
      method: 'POST',
      headers: jsonHeaders(true),
      body: JSON.stringify({ decision }),
    }),

  recordAttendance: (payload) =>
    request('/api/attendance', {
      method: 'POST',
      headers: jsonHeaders(true),
      body: JSON.stringify(payload),
    }),

  publishResults: (note) =>
    request('/api/results/publish', {
      method: 'POST',
      headers: jsonHeaders(true),
      body: JSON.stringify({ note: note || undefined }),
    }),
  rebuildResults: () =>
    request('/api/results/rebuild', {
      method: 'POST',
      headers: { 'x-api-key': getAdminKey() },
    }),
  getMeritList: (page = 1, limit = 50) => request(`/api/results?page=${page}&limit=${limit}`),
  getCandidateResult: (appId) => request(`/api/results/${encodeURIComponent(appId)}`),
  listNotifications: (appId) =>
    request(appId ? `/api/notifications?applicationId=${encodeURIComponent(appId)}` : '/api/notifications', {
      headers: { 'x-api-key': getAdminKey() },
    }),
};
