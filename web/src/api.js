const base = '';

async function req(method, url, body) {
  const res = await fetch(base + url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

export const api = {
  listPlans: () => req('GET', '/api/plans'),
  getPlan: (id) => req('GET', `/api/plans/${id}`),
  batchUpdate: (planId, changes) => req('POST', `/api/plans/${planId}/batch-update`, { changes }),
  recalc: (planId, changes) => req('POST', `/api/plans/${planId}/recalc`, { changes }),
  findSlot: (planId, payload) => req('POST', `/api/plans/${planId}/find-slot`, payload),
  submit: (planId) => req('POST', `/api/plans/${planId}/submit`),
  versions: (planId) => req('GET', `/api/plans/${planId}/versions`),
  versionDiff: (vid) => req('GET', `/api/versions/${vid}/diff`),
  approve: (vid) => req('POST', `/api/versions/${vid}/approve`),
  reject: (vid, comment) => req('POST', `/api/versions/${vid}/reject`, { comment }),
  checklist: (planId) => req('GET', `/api/plans/${planId}/checklist`),
  checkItem: (id, done) => req('PATCH', `/api/checklist/${id}`, { done }),
  setActual: (stepId, payload) => req('PATCH', `/api/steps/${stepId}/actual`, payload),
};
