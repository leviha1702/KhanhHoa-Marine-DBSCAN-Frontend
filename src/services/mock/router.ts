// Bộ giả lập API: cùng đường dẫn, phương thức, mã lỗi như docs/02-ky-thuat/architecture.md §10.
import { apiError, type Method as HttpMethod } from '../client';
import type { ClusteringRun, Method, Page, Role } from '../types';
import { clusterSummaries, kDistance, mean, monthStats } from './compute';
import { audit, getDb, nextId, RESEARCHER_ID, save, type MockBatch, type MockDb, type MockRun, type MockUser } from './db';
import { loadBaseRuns, loadGrid, loadLabels, loadValues } from './static-data';

type Body = Record<string, any>;
interface Ctx { db: MockDb; q: URLSearchParams; body: Body; p: string[]; me: MockUser | null }
type Handler = (c: Ctx) => unknown | Promise<unknown>;
interface Route { method: HttpMethod; re: RegExp; auth: Role[] | null; h: Handler }

const R: Role[] = ['researcher'];
const A: Role[] = ['admin'];
const RA: Role[] = ['researcher', 'admin'];
const routes: Route[] = [];
const on = (method: HttpMethod, pattern: string, auth: Role[] | null, h: Handler) =>
  routes.push({ method, re: new RegExp('^' + pattern.replace(/:\w+/g, '([^/]+)') + '$'), auth, h });

export const SCENARIO_KEY = 'khdb-mock-scenario';
const scenario = () => sessionStorage.getItem(SCENARIO_KEY) ?? '';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const now = () => new Date().toISOString();
const methodKey = (m: Method) => (m === 'network_adaptive' ? 'network' : m);

function paginate<T>(rows: T[], q: URLSearchParams): Page<T> {
  const page = Math.max(1, Number(q.get('page') ?? 1));
  const per = Math.max(1, Number(q.get('per_page') ?? 20));
  return { data: rows.slice((page - 1) * per, page * per), total: rows.length, page, per_page: per };
}
function find<T extends { id: number }>(rows: T[], id: string, what: string): T {
  const row = rows.find((r) => r.id === Number(id));
  if (!row) throw apiError(404, `Không tìm thấy ${what}.`);
  return row;
}
function months(from: string, to: string, all: string[]) { return all.filter((m) => m >= from && m <= to); }
function publicRun(run: MockRun) {
  const { created_ts: _created, ...rest } = run;
  return rest as ClusteringRun;
}

// ---------- Mô phỏng job nền ----------
async function refreshRun(db: MockDb, run: MockRun) {
  if (run.status !== 'queued' && run.status !== 'running') return;
  const elapsed = Date.now() - run.created_ts;
  if (elapsed < 1500) { run.status = 'queued'; return; }
  if (elapsed < 4500) { run.status = 'running'; return; }
  if (run.min_pts >= 60 || run.eps <= 0.03) {
    run.status = 'failed';
    db.notifications.unshift({ id: nextId(db, 'notifications'), user_id: run.user_id, type: 'run_failed', title: `Lần chạy #${run.id} lỗi: không tìm thấy cụm nào với ε = ${run.eps}`, link: `/app/lan-chay/${run.id}`, read_at: null, created_at: now() });
    save();
    return;
  }
  const base = (await loadBaseRuns()).find((b) => b.month === run.month && b.method === methodKey(run.method));
  const f = base ? 1 + (run.eps - base.eps) * 0.4 : 1;
  Object.assign(run, {
    status: 'done',
    n_clusters: base?.n_clusters ?? 5,
    noise_ratio: base ? Math.min(0.6, Math.max(0, +(base.noise_ratio / f).toFixed(4))) : 0.1,
    silhouette: base?.silhouette != null ? +(base.silhouette * f).toFixed(4) : null,
    davies_bouldin: base?.davies_bouldin != null ? +(base.davies_bouldin / f).toFixed(4) : null,
    spatial_fragments: base?.spatial_fragments ?? 1,
    ari_prev_month: base?.ari_prev_month ?? null,
    runtime_ms: base?.runtime_ms ?? 700,
  });
  save();
}

async function refreshBatch(db: MockDb, b: MockBatch) {
  if (b.status !== 'queued' && b.status !== 'running') return;
  const done = Math.min(b.total_runs, Math.floor((Date.now() - b.created_ts) / 180));
  b.done_runs = Math.max(b.done_runs, done);
  b.status = b.done_runs >= b.total_runs ? 'done' : 'running';
  if (b.status === 'done' && !b.notified) {
    b.notified = true;
    const base = await loadBaseRuns();
    const grid = await loadGrid();
    for (const m of months(b.month_from, b.month_to, grid.months)) {
      for (const method of b.methods) {
        const br = base.find((x) => x.month === m && x.method === methodKey(method));
        if (!br) continue;
        db.runs.push({
          id: nextId(db, 'runs'), user_id: b.user_id, user_name: db.users.find((u) => u.id === b.user_id)?.name ?? '', batch_id: b.id,
          dataset_version_id: 1, region_id: 1, network_id: method.startsWith('network') ? 1 : null, method, month: m, ...b.params,
          status: 'done', n_clusters: br.n_clusters, noise_ratio: br.noise_ratio, silhouette: br.silhouette, davies_bouldin: br.davies_bouldin,
          spatial_fragments: br.spatial_fragments, ari_prev_month: br.ari_prev_month, runtime_ms: br.runtime_ms, is_published: false,
          created_at: now(), created_ts: Date.now(),
        });
      }
    }
    db.notifications.unshift({ id: nextId(db, 'notifications'), user_id: b.user_id, type: 'batch_done', title: `Lô #${b.id} đã chạy xong: ${b.total_runs - b.failed_runs} thành công, ${b.failed_runs} lỗi`, link: '/app/lo', read_at: null, created_at: now() });
  }
  save();
}

// ---------- Xác thực ----------
on('POST', '/auth/login', null, ({ db, body }) => {
  const email = String(body.email ?? '').trim().toLowerCase();
  const user = db.users.find((u) => u.email === email && !u.deleted_at);
  if (user?.locked_until && Date.parse(user.locked_until) > Date.now()) {
    const mins = Math.ceil((Date.parse(user.locked_until) - Date.now()) / 60000);
    throw apiError(429, `Tài khoản đang bị khóa tạm. Thử lại sau ${mins} phút.`);
  }
  if (!user || user.password !== body.password) {
    db.loginFails[email] = (db.loginFails[email] ?? 0) + 1;
    if (user && db.loginFails[email] >= 5) {
      user.locked_until = new Date(Date.now() + 15 * 60000).toISOString();
      db.loginFails[email] = 0;
      save();
      throw apiError(429, 'Sai mật khẩu 5 lần. Tài khoản bị khóa tạm 15 phút.');
    }
    save();
    throw apiError(422, 'Email hoặc mật khẩu không đúng.', { email: [`Còn ${Math.max(0, 5 - (db.loginFails[email] ?? 0))} lần thử trước khi bị khóa tạm.`] });
  }
  if (!user.is_active) throw apiError(403, 'Tài khoản đã bị khóa. Liên hệ quản trị viên.');
  db.loginFails[email] = 0;
  db.sessionUserId = user.id;
  audit(db, user.id, 'auth.login', 'user', user.id);
  save();
  const { password: _p, ...me } = user;
  return me;
});
on('POST', '/auth/logout', RA, ({ db, me }) => { audit(db, me!.id, 'auth.logout', 'user', me!.id); db.sessionUserId = null; save(); return { ok: true }; });
on('GET', '/auth/me', RA, ({ me }) => { const { password: _p, ...rest } = me!; return rest; });
on('POST', '/auth/change-password', RA, ({ db, me, body }) => {
  if (body.current_password !== me!.password) throw apiError(422, 'Mật khẩu hiện tại không đúng.', { current_password: ['Mật khẩu hiện tại không đúng.'] });
  if (String(body.password ?? '').length < 8) throw apiError(422, 'Mật khẩu mới phải có ít nhất 8 ký tự.', { password: ['Ít nhất 8 ký tự.'] });
  if (body.password_confirmation !== undefined && body.password_confirmation !== body.password) throw apiError(422, 'Mật khẩu nhập lại không khớp.', { password: ['Mật khẩu nhập lại không khớp.'] });
  me!.password = body.password; me!.must_change_password = false;
  audit(db, me!.id, 'auth.change_password', 'user', me!.id);
  save();
  return { ok: true };
});

// ---------- Công khai ----------
on('GET', '/public/regions', null, ({ db }) => (scenario() === 'empty' ? [] : db.regions.filter((r) => r.has_data && !r.deleted_at)));
on('GET', '/public/regions/:id/grid', null, async ({ db, p }) => {
  find(db.regions, p[0], 'vùng');
  if (p[0] !== '1') throw apiError(404, 'Vùng chưa có dữ liệu ô lưới.');
  return { region_id: 1, ...(await loadGrid()) };
});
on('GET', '/public/regions/:id/months', null, async ({ db, p, me }) => {
  find(db.regions, p[0], 'vùng');
  if (p[0] !== '1') return { months: [], published: {} };
  const grid = await loadGrid();
  const published: Record<string, string[]> = {};
  for (const r of db.runs.filter((x) => x.region_id === Number(p[0]) && (x.is_published || me))) {
    if (!r.is_published) continue;
    (published[r.method] ??= []).push(r.month);
  }
  return { months: grid.months, published };
});
on('GET', '/public/regions/:id/values', null, async ({ q }) => loadValues(q.get('month') ?? '2020-01'));
on('GET', '/public/regions/:id/clusters', null, async ({ db, p, q }) => {
  const month = q.get('month')!; const method = (q.get('method') ?? 'network') as Method;
  const run = db.runs.find((r) => r.region_id === Number(p[0]) && r.month === month && r.method === method && r.is_published);
  if (!run) throw apiError(404, 'Chưa có kết quả được công bố cho tháng và phương pháp này.');
  const [grid, values, labels] = await Promise.all([loadGrid(), loadValues(month), loadLabels(method, month)]);
  return { run: publicRun(run), labels, clusters: clusterSummaries(grid.cells, grid.step, values, labels) };
});
on('GET', '/public/regions/:id/cells/:cid', null, async ({ db, p, q }) => {
  const month = q.get('month')!;
  const [grid, values] = await Promise.all([loadGrid(), loadValues(month)]);
  const i = grid.cells.findIndex((c) => c[0] === Number(p[1]));
  if (i < 0) throw apiError(404, 'Không tìm thấy ô lưới.');
  const labels: Partial<Record<Method, number | null>> = {};
  for (const m of ['baseline', 'spatial', 'network'] as Method[]) {
    const run = db.runs.find((r) => r.month === month && r.method === m && r.is_published);
    labels[m] = run ? (await loadLabels(m, month))[i] : null;
  }
  const [id, row, col, lat, lon] = grid.cells[i];
  return { id, row, col, lat, lon, month, t: values.t[i], s: values.s[i], u: values.u[i], v: values.v[i], speed: Math.hypot(values.u[i], values.v[i]), labels };
});
function comparison(runs: MockRun[], from: string, to: string) {
  const inRange = runs.filter((r) => r.month >= from && r.month <= to && r.status === 'done');
  const methods: Method[] = ['baseline', 'spatial', 'network'];
  const avg = (rs: MockRun[], k: keyof ClusteringRun) => { const v = rs.map((r) => r[k] as number | null).filter((x): x is number => x != null); return v.length ? +mean(v).toFixed(4) : null; };
  const rows = methods.map((m) => { const rs = inRange.filter((r) => r.method === m); return { method: m, months: rs.length, silhouette: avg(rs, 'silhouette'), davies_bouldin: avg(rs, 'davies_bouldin'), noise_ratio: avg(rs, 'noise_ratio'), n_clusters: avg(rs, 'n_clusters'), spatial_fragments: avg(rs, 'spatial_fragments'), runtime_ms: avg(rs, 'runtime_ms') }; });
  const ms = [...new Set(inRange.map((r) => r.month))].sort();
  const series = ms.map((month) => ({ month, values: Object.fromEntries(methods.map((m) => [m, inRange.find((r) => r.month === month && r.method === m)])) }));
  return { rows: scenario() === 'empty' ? [] : rows.filter((r) => r.months > 0), series: scenario() === 'empty' ? [] : series };
}
on('GET', '/public/regions/:id/comparison', null, ({ db, p, q }) => comparison(db.runs.filter((r) => r.region_id === Number(p[0]) && r.is_published && r.batch_id === 1), q.get('from') ?? '2020-01', q.get('to') ?? '2024-12'));
on('POST', '/feedbacks', null, ({ db, body: raw, me }) => {
  const body = raw instanceof FormData ? { ...Object.fromEntries(raw), images: raw.getAll('images[]') } : raw;
  if (!String(body.content ?? '').trim()) throw apiError(422, 'Vui lòng nhập nội dung phản hồi.', { content: ['Bắt buộc.'] });
  const fb = { id: nextId(db, 'feedbacks'), user_id: me?.id ?? null, user_name: me?.name ?? null, handled_by: null, type: body.type ?? 'bug', content: body.content, page: body.page ?? '/', email: body.email ?? me?.email ?? null, image_count: body.images?.length ?? 0, image_path: body.images?.length ? 'feedback/mau' : null, status: 'new' as const, created_at: now() };
  db.feedbacks.unshift(fb);
  db.notifications.unshift({ id: nextId(db, 'notifications'), user_id: 1, type: 'feedback_new', title: `Phản hồi mới: ${String(body.content).slice(0, 60)}`, link: '/app/quan-tri/phan-hoi', read_at: null, created_at: now() });
  save();
  return fb;
});

// ---------- Vùng, dữ liệu ----------
on('GET', '/regions', RA, ({ db, q }) => (scenario() === 'empty' ? [] : db.regions.filter((r) => Boolean(r.deleted_at) === (q.get('status') === 'deleted'))));
on('POST', '/regions', A, ({ db, body, me }) => {
  const errs: Record<string, string[]> = {};
  if (!String(body.name ?? '').trim()) errs.name = ['Bắt buộc.'];
  if (!(Number(body.lat_min) < Number(body.lat_max))) errs.lat_max = ['Vĩ độ max phải lớn hơn min.'];
  if (!(Number(body.lon_min) < Number(body.lon_max))) errs.lon_max = ['Kinh độ max phải lớn hơn min.'];
  if (Object.keys(errs).length) throw apiError(422, 'Dữ liệu chưa hợp lệ.', errs);
  const r = { id: nextId(db, 'regions'), name: body.name, lat_min: +body.lat_min, lat_max: +body.lat_max, lon_min: +body.lon_min, lon_max: +body.lon_max, created_at: now(), has_data: false, has_published: false };
  db.regions.push(r); audit(db, me!.id, 'region.create', 'region', r.id); save();
  return r;
});
on('PATCH', '/regions/:id', A, ({ db, p, body, me }) => {
  const r = find(db.regions, p[0], 'vùng');
  if (r.has_data && ['lat_min', 'lat_max', 'lon_min', 'lon_max'].some((k) => body[k] !== undefined && Number(body[k]) !== (r as any)[k])) throw apiError(422, 'Vùng đã có dữ liệu: chỉ sửa được tên.');
  Object.assign(r, { name: body.name ?? r.name }); audit(db, me!.id, 'region.update', 'region', r.id); save();
  return r;
});
// N11 xóa mềm vùng: gõ đúng tên để xác nhận; dữ liệu giữ nguyên, khôi phục được
on('DELETE', '/regions/:id', A, ({ db, p, body, me }) => {
  const r = find(db.regions, p[0], 'vùng');
  if (r.deleted_at) throw apiError(404, 'Không tìm thấy vùng.');
  if (String(body?.name ?? '').trim() !== r.name) throw apiError(422, 'Tên xác nhận không khớp tên vùng.', { name: ['Gõ đúng tên vùng để xác nhận xóa.'] });
  r.deleted_at = now(); audit(db, me!.id, 'region.delete', 'region', r.id); save();
  return null;
});
on('POST', '/regions/:id/restore', A, ({ db, p, me }) => {
  const r = find(db.regions, p[0], 'vùng');
  if (!r.deleted_at) throw apiError(422, 'Vùng chưa bị xóa.');
  r.deleted_at = null; audit(db, me!.id, 'region.restore', 'region', r.id); save();
  return r;
});
on('GET', '/regions/:id/dataset-versions', RA, ({ db, p }) => db.datasetVersions.filter((d) => d.region_id === Number(p[0])));
const mockUploads = new Map<string, { file_name: string; size: number }>();
on('POST', '/regions/:id/dataset-versions/preview', A, ({ db, p, body }) => {
  find(db.regions, p[0], 'vùng');
  const file = (body as unknown as FormData).get?.('file') as File | null;
  const isNc = !!file && file.name.toLowerCase().endsWith('.nc');
  if (!file || !(isNc || file.name.toLowerCase().endsWith('.csv'))) throw apiError(422, 'Chỉ nhận tệp CSV hoặc NetCDF (.nc).', { file: ['Chỉ nhận tệp CSV hoặc NetCDF (.nc).'] });
  if (file.size > 50 * 1024 * 1024) throw apiError(422, 'Tệp vượt quá 50 MB.', { file: ['Tối đa 50 MB.'] });
  const upload_id = `${file.size.toString(16)}${file.name.length}`.padEnd(64, '0');
  mockUploads.set(upload_id, { file_name: file.name, size: file.size });
  return {
    upload_id, file_name: file.name, size: file.size, header: ['time', 'row', 'col', 'latitude', 'longitude', 'thetao', 'so', 'uo', 'vo'],
    total_rows: 64560, valid_rows: 64560, skipped_rows: 0, skipped_by_reason: {}, errors: [], warnings: [], months: 60, cells: 1076,
    period_from: '2020-01', period_to: '2024-12', existing_version: null,
    source: isNc ? { format: 'netcdf' as const, file_name: file.name, rows: 64560, months: 60, cells: 1076, dropped: 8700, outside: 0, step: 0.083333, depth: 0.494 } : undefined,
    rows: Array.from({ length: 20 }, (_, i) => ({ line: i + 2, status: 'ok' })),
  };
});
on('POST', '/regions/:id/dataset-versions', A, ({ db, p, body, me }) => {
  const r = find(db.regions, p[0], 'vùng');
  const up = mockUploads.get(String(body.upload_id));
  if (!up) throw apiError(422, 'Phiên tải lên đã hết hạn hoặc tệp không có dòng hợp lệ. Tải tệp lên lại.', { upload_id: ['Không hợp lệ.'] });
  const d = { id: nextId(db, 'datasetVersions'), region_id: r.id, code: body.code || `CSV-${new Date().toISOString().slice(0, 10)}`, period_from: '2020-01', period_to: '2024-12', file_path: `raw/${r.id}/${body.upload_id}.csv`, is_active: false, status: 'importing' as const, row_count: 0, created_at: now() };
  db.datasetVersions.unshift(d); audit(db, me!.id, 'dataset.import', 'dataset_version', d.id); save();
  setTimeout(async () => { const x = (await getDb()).datasetVersions.find((v) => v.id === d.id); if (x) { x.status = 'ready'; x.row_count = 64560; r.has_data = true; save(); } }, 4000);
  return d;
});
on('GET', '/regions/:id/downloads', A, () => ({ configured: false, dataset: 'cmems_mod_glo_phy_my_0.083deg_P1M-m', first_month: '1993-01', max_months: 120, items: [] }));
on('POST', '/regions/:id/downloads', A, () => { throw apiError(503, 'Chưa cấu hình tài khoản Copernicus Marine (COPERNICUSMARINE_SERVICE_USERNAME/PASSWORD). Chức năng tải dữ liệu tạm chưa dùng được.'); });
on('GET', '/dataset-versions/:id', RA, ({ db, p }) => find(db.datasetVersions, p[0], 'phiên bản dữ liệu'));
on('PATCH', '/dataset-versions/:id', A, ({ db, p, body, me }) => {
  const d = find(db.datasetVersions, p[0], 'phiên bản dữ liệu');
  if (body.is_active) db.datasetVersions.filter((x) => x.region_id === d.region_id).forEach((x) => { x.is_active = x.id === d.id; });
  audit(db, me!.id, 'dataset.activate', 'dataset_version', d.id); save();
  return d;
});
on('DELETE', '/dataset-versions/:id', A, ({ db, p, me }) => {
  const d = find(db.datasetVersions, p[0], 'phiên bản dữ liệu');
  if (d.is_active) throw apiError(409, 'Không xóa được phiên bản đang dùng. Kích hoạt phiên bản khác trước.');
  if (db.runs.some((r) => r.dataset_version_id === d.id)) throw apiError(409, 'Phiên bản này đã có lần chạy, không xóa được.');
  db.datasetVersions = db.datasetVersions.filter((x) => x.id !== d.id); audit(db, me!.id, 'dataset.delete', 'dataset_version', d.id); save();
  return { ok: true };
});
on('GET', '/dataset-versions/:id/stats', RA, async ({ q }) => monthStats(q.get('month') ?? '2020-01', await loadValues(q.get('month') ?? '2020-01')));
on('GET', '/dataset-versions/:id/observations', RA, async ({ q }) => {
  const month = q.get('month') ?? '2020-01';
  const [grid, v] = await Promise.all([loadGrid(), loadValues(month)]);
  const rows = grid.cells.map((c, i) => ({ cell_id: c[0], row: c[1], col: c[2], lat: c[3], lon: c[4], t: v.t[i], s: v.s[i], u: v.u[i], v: v.v[i] }));
  return paginate(scenario() === 'empty' ? [] : rows, q);
});
on('GET', '/dataset-versions/:id/k-distance', R, async ({ q }) => kDistance(await loadValues(q.get('month') ?? '2020-01'), Number(q.get('k') ?? 4)));

// ---------- Mạng lưới ----------
on('GET', '/regions/:id/networks', RA, ({ db, p }) => {
  for (const n of db.networks) if (n.status === 'building' && Date.now() - n.created_ts > 3000) { n.status = 'ready'; save(); }
  return db.networks.filter((n) => n.region_id === Number(p[0]));
});
on('POST', '/regions/:id/networks', A, ({ db, p, body, me }) => {
  const r = find(db.regions, p[0], 'vùng');
  if (!r.has_data) throw apiError(422, 'Vùng chưa có dữ liệu. Nhập dữ liệu (F2.3) trước khi dựng mạng lưới.');
  const conn = Number(body.connectivity) === 8 ? 8 : 4;
  const n = { id: nextId(db, 'networks'), region_id: r.id, h: Number(body.h ?? 2), connectivity: conn as 4 | 8, node_count: 1076, edge_count: conn === 8 ? 3912 : 2009, status: 'building' as const, created_at: now(), created_ts: Date.now() };
  db.networks.push(n); audit(db, me!.id, 'network.build', 'grid_network', n.id); save();
  return n;
});
on('GET', '/networks/:id', RA, ({ db, p }) => find(db.networks, p[0], 'mạng lưới'));
on('DELETE', '/networks/:id', A, ({ db, p, me }) => {
  const n = find(db.networks, p[0], 'mạng lưới');
  if (n.status === 'building') throw apiError(409, 'Mạng lưới đang dựng. Chờ dựng xong rồi xóa.');
  const used = db.runs.filter((r) => r.network_id === n.id).length;
  if (used) throw apiError(409, `Mạng lưới đang được ${used} lần chạy dùng (để tái lập kết quả). Xóa các lần chạy, lô đó trước.`);
  db.networks = db.networks.filter((x) => x.id !== n.id); audit(db, me!.id, 'network.delete', 'grid_network', n.id); save();
  return { ok: true };
});
on('GET', '/networks/:id/edges', RA, async ({ db, p }) => {
  const net = find(db.networks, p[0], 'mạng lưới');
  const grid = await loadGrid();
  const idx = new Map(grid.cells.map((c, i) => [`${c[1]},${c[2]}`, i]));
  const dirs = net.connectivity === 8 ? [[0, 1], [1, 0], [1, 1], [1, -1]] : [[0, 1], [1, 0]];
  const edges: [number, number][] = [];
  grid.cells.forEach((c, i) => dirs.forEach(([dr, dc]) => { const j = idx.get(`${c[1] + dr},${c[2] + dc}`); if (j !== undefined) edges.push([i, j]); }));
  return { network: net, edges, degree_avg: +((2 * edges.length) / grid.cells.length).toFixed(2) };
});

// ---------- Lần chạy ----------
on('GET', '/runs', RA, async ({ db, q, me }) => {
  for (const r of db.runs) await refreshRun(db, r);
  let rows = [...db.runs].sort((a, b) => b.created_ts - a.created_ts || b.id - a.id);
  const f = (k: string) => q.get(k);
  if (f('region_id')) rows = rows.filter((r) => r.region_id === Number(f('region_id')));
  if (f('method')) rows = rows.filter((r) => r.method === f('method'));
  if (f('month')) rows = rows.filter((r) => r.month === f('month'));
  if (f('status')) rows = rows.filter((r) => r.status === f('status'));
  if (f('mine') === '1') rows = rows.filter((r) => r.user_id === me!.id);
  if (f('published') === '1') rows = rows.filter((r) => r.is_published);
  if (f('published') === '0') rows = rows.filter((r) => !r.is_published && r.status === 'done');
  if (scenario() === 'empty') rows = [];
  return paginate(rows.map(publicRun), q);
});
on('POST', '/runs', R, ({ db, body, me }) => {
  const errs: Record<string, string[]> = {};
  if (!(Number(body.eps) > 0)) errs.eps = ['ε phải lớn hơn 0.'];
  if (!Number.isInteger(Number(body.min_pts)) || Number(body.min_pts) < 2) errs.min_pts = ['MinPts là số nguyên từ 2.'];
  for (const k of ['w_t', 'w_s', 'w_x']) if (Number(body[k]) < 0) errs[k] = ['Trọng số không âm.'];
  if (!body.month) errs.month = ['Chọn tháng.'];
  if (String(body.method).startsWith('network') && !body.network_id) errs.network_id = ['Vùng chưa có mạng lưới: dựng mạng lưới (F3) trước.'];
  if (Object.keys(errs).length) throw apiError(422, 'Cấu hình chưa hợp lệ.', errs);
  const run: MockRun = {
    id: nextId(db, 'runs'), user_id: me!.id, user_name: me!.name, batch_id: null, dataset_version_id: Number(body.dataset_version_id ?? 1),
    region_id: db.datasetVersions.find((v) => v.id === Number(body.dataset_version_id))?.region_id ?? 1,
    network_id: body.network_id ? Number(body.network_id) : null, method: body.method, month: body.month,
    eps: Number(body.eps), min_pts: Number(body.min_pts), w_t: Number(body.w_t ?? 1), w_s: Number(body.w_s ?? 1), w_x: Number(body.w_x ?? 0),
    status: 'queued', n_clusters: null, noise_ratio: null, silhouette: null, davies_bouldin: null, spatial_fragments: null, ari_prev_month: null, runtime_ms: null,
    is_published: false, created_at: now(), created_ts: Date.now(),
  };
  db.runs.push(run); audit(db, me!.id, 'run.create', 'clustering_run', run.id); save();
  return publicRun(run);
});
on('GET', '/runs/:id', RA, async ({ db, p }) => { const r = find(db.runs, p[0], 'lần chạy'); await refreshRun(db, r); return publicRun(r); });
on('GET', '/runs/:id/labels', RA, async ({ db, p }) => {
  const run = find(db.runs, p[0], 'lần chạy'); await refreshRun(db, run);
  if (run.status !== 'done') throw apiError(409, 'Lần chạy chưa hoàn thành.');
  const [grid, values, labels] = await Promise.all([loadGrid(), loadValues(run.month), loadLabels(run.method, run.month)]);
  return { run: publicRun(run), labels, clusters: clusterSummaries(grid.cells, grid.step, values, labels) };
});
on('DELETE', '/runs/:id', R, ({ db, p, me }) => {
  const run = find(db.runs, p[0], 'lần chạy');
  if (run.user_id !== me!.id) throw apiError(403, 'Chỉ xóa được lần chạy của chính mình.');
  if (run.is_published) throw apiError(409, 'Lần chạy đã công bố, không xóa được.');
  db.runs = db.runs.filter((r) => r.id !== run.id); audit(db, me!.id, 'run.delete', 'clustering_run', run.id); save();
  return { ok: true };
});
on('POST', '/runs/:id/metrics', R, ({ db, p }) => publicRun(find(db.runs, p[0], 'lần chạy')));
on('POST', '/runs/:id/publish', A, ({ db, p, body, me }) => {
  const run = find(db.runs, p[0], 'lần chạy');
  if (run.status !== 'done') throw apiError(422, 'Chỉ công bố được lần chạy đã hoàn thành.');
  const current = db.runs.find((r) => r.id !== run.id && r.is_published && r.region_id === run.region_id && r.method === run.method && r.month === run.month);
  if (current && !body.confirm) throw apiError(409, `Đã có bản công bố #${current.id} cho ${run.month}. Xác nhận để thay thế.`, { current_id: [String(current.id)] });
  if (current) current.is_published = false;
  run.is_published = true; audit(db, me!.id, 'run.publish', 'clustering_run', run.id); save();
  return publicRun(run);
});
on('DELETE', '/runs/:id/publish', A, ({ db, p, me }) => { const run = find(db.runs, p[0], 'lần chạy'); run.is_published = false; audit(db, me!.id, 'run.unpublish', 'clustering_run', run.id); save(); return publicRun(run); });

// ---------- Lô ----------
on('GET', '/batches', R, async ({ db, me, q }) => {
  for (const b of db.batches) await refreshBatch(db, b);
  return paginate(scenario() === 'empty' ? [] : db.batches.filter((b) => b.user_id === me!.id).sort((a, b) => b.id - a.id), q);
});
on('POST', '/batches', R, async ({ db, body, me }) => {
  for (const b of db.batches) await refreshBatch(db, b);
  if (db.batches.some((b) => b.user_id === me!.id && (b.status === 'running' || b.status === 'queued'))) throw apiError(409, 'Bạn đang có một lô chạy. Chờ lô xong hoặc hủy lô trước khi tạo lô mới.');
  const methods = (body.methods ?? []) as Method[];
  if (!db.datasetVersions.some((v) => v.id === Number(body.dataset_version_id) && v.status === 'ready')) throw apiError(422, 'Vùng chưa có phiên bản dữ liệu sẵn sàng. Nhập dữ liệu (F2.3) trước.');
  if (!methods.length) throw apiError(422, 'Chọn ít nhất một thuật toán.', { methods: ['Chọn ít nhất một thuật toán.'] });
  if (!(body.month_from <= body.month_to)) throw apiError(422, 'Tháng bắt đầu phải trước tháng kết thúc.', { month_to: ['Phải sau tháng bắt đầu.'] });
  const grid = await loadGrid();
  const total = months(body.month_from, body.month_to, grid.months).length * methods.length;
  const b: MockBatch = { id: nextId(db, 'batches'), user_id: me!.id, total_runs: total, done_runs: 0, failed_runs: 0, reused_runs: 0, status: 'queued', methods, month_from: body.month_from, month_to: body.month_to, created_at: now(), created_ts: Date.now(), params: { eps: Number(body.eps), min_pts: Number(body.min_pts), w_t: Number(body.w_t ?? 1), w_s: Number(body.w_s ?? 1), w_x: Number(body.w_x ?? 0) }, notified: false, cancelled_at_done: null };
  db.batches.push(b); audit(db, me!.id, 'batch.create', 'run_batch', b.id); save();
  return b;
});
on('GET', '/batches/:id', R, async ({ db, p }) => { const b = find(db.batches, p[0], 'lô'); await refreshBatch(db, b); return b; });
on('POST', '/batches/:id/cancel', R, async ({ db, p, me }) => {
  const b = find(db.batches, p[0], 'lô'); await refreshBatch(db, b);
  if (b.status !== 'running' && b.status !== 'queued') throw apiError(409, 'Lô đã kết thúc, không hủy được.');
  b.status = 'cancelled'; b.cancelled_at_done = b.done_runs; audit(db, me!.id, 'batch.cancel', 'run_batch', b.id); save();
  return b;
});
on('DELETE', '/batches/:id', R, async ({ db, p, me }) => {
  const b = find(db.batches, p[0], 'lô'); await refreshBatch(db, b);
  if (b.user_id !== me!.id) throw apiError(403, 'Chỉ xóa được lô của chính mình.');
  if (b.status === 'running' || b.status === 'queued') throw apiError(409, 'Lô đang chạy. Hủy lô trước rồi xóa.');
  const runs = db.runs.filter((r) => r.batch_id === b.id);
  const pub = runs.filter((r) => r.is_published).length;
  if (pub) throw apiError(409, `Lô có ${pub} lần chạy đã công bố. Hủy công bố trước rồi xóa.`);
  db.runs = db.runs.filter((r) => r.batch_id !== b.id); db.batches = db.batches.filter((x) => x.id !== b.id);
  audit(db, me!.id, 'batch.delete', 'run_batch', b.id); save();
  return { deleted_runs: runs.length, kept_runs: 0 };
});

// ---------- Mẫu cấu hình ----------
on('GET', '/config-templates', R, ({ db, me }) => (scenario() === 'empty' ? [] : db.templates.filter((t) => t.user_id === me!.id)));
function validTemplate(db: MockDb, body: Body, userId: number, id?: number) {
  if (!String(body.name ?? '').trim()) throw apiError(422, 'Nhập tên mẫu.', { name: ['Bắt buộc.'] });
  if (db.templates.some((t) => t.user_id === userId && t.id !== id && t.name.trim().toLowerCase() === String(body.name).trim().toLowerCase())) throw apiError(422, 'Tên mẫu đã tồn tại.', { name: ['Tên mẫu trùng với một mẫu khác của bạn.'] });
}
on('POST', '/config-templates', R, ({ db, body, me }) => { validTemplate(db, body, me!.id); const t = { id: nextId(db, 'templates'), user_id: me!.id, name: String(body.name).trim(), method: body.method, params: body.params, created_at: now(), use_count: 0 }; db.templates.push(t); save(); return t; });
on('PATCH', '/config-templates/:id', R, ({ db, p, body, me }) => { const t = find(db.templates, p[0], 'mẫu'); if (body.name !== undefined) validTemplate(db, body, me!.id, t.id); Object.assign(t, body); save(); return t; });
on('DELETE', '/config-templates/:id', R, ({ db, p }) => { find(db.templates, p[0], 'mẫu'); db.templates = db.templates.filter((t) => t.id !== Number(p[0])); save(); return { ok: true }; });

// ---------- Đánh giá ----------
on('GET', '/comparison', RA, ({ db, q }) => comparison(db.runs.filter((r) => r.dataset_version_id === Number(q.get('dataset_version') ?? 1) && r.batch_id === 1), q.get('from') ?? '2020-01', q.get('to') ?? '2024-12'));
on('GET', '/stability', RA, ({ db, q }) => {
  const method = (q.get('method') ?? 'network') as Method;
  const rs = db.runs.filter((r) => r.batch_id === 1 && r.method === method && r.month >= (q.get('from') ?? '2020-01') && r.month <= (q.get('to') ?? '2024-12')).sort((a, b) => a.month.localeCompare(b.month));
  return scenario() === 'empty' ? [] : rs.map((r) => ({ month: r.month, ari: r.ari_prev_month, run_id: r.id }));
});
on('GET', '/reports', R, ({ db, q }) => {
  for (const r of db.reports) if (r.status === 'queued' && Date.now() - r.created_ts > 2500) { r.status = 'done'; save(); }
  return paginate(scenario() === 'empty' ? [] : [...db.reports].sort((a, b) => b.id - a.id), q);
});
on('POST', '/reports', R, ({ db, body, me }) => {
  if (!body.sections?.length) throw apiError(422, 'Chọn ít nhất một nội dung.', { sections: ['Chọn ít nhất một nội dung.'] });
  const r = { id: nextId(db, 'reports'), name: body.name || 'Báo cáo', format: body.format, status: 'queued' as const, created_at: now(), created_ts: Date.now() };
  db.reports.push(r); audit(db, me!.id, 'report.create', 'report', r.id); save();
  return r;
});
on('DELETE', '/reports/:id', R, ({ db, p, me }) => {
  const r = find(db.reports, p[0], 'báo cáo');
  if (r.status === 'queued') throw apiError(409, 'Báo cáo đang được tạo, chờ xong rồi xóa.');
  db.reports = db.reports.filter((x) => x.id !== r.id); audit(db, me!.id, 'report.delete', 'report', r.id); save();
  return { ok: true };
});
on('GET', '/reports/:id/download', R, ({ db, p }) => {
  const r = find(db.reports, p[0], 'báo cáo');
  if (r.status !== 'done') throw apiError(409, 'Báo cáo chưa tạo xong.');
  const csv = 'phuong_phap,silhouette,davies_bouldin,ty_le_nhieu\nbaseline,0.26,0.73,0.12\nspatial,0.33,0.76,0.13\nnetwork,0.05,1.27,0.10\n';
  return { filename: `${r.name}.${r.format === 'xlsx' ? 'csv' : r.format === 'pdf' ? 'txt' : 'csv'}`, mime: 'text/plain;charset=utf-8', content: r.format === 'pdf' ? `${r.name}\n(Bản PDF thật do máy chủ tạo; đây là dữ liệu mẫu.)\n\n${csv}` : csv };
});

// ---------- Quản trị ----------
const safeUser = ({ password: _p, ...u }: MockUser) => u;
const liveUser = (db: MockDb, id: string) => { const u = find(db.users, id, 'tài khoản'); if (u.deleted_at) throw apiError(404, 'Không tìm thấy tài khoản.'); return u; };
on('GET', '/users', A, ({ db, q }) => {
  const deleted = q.get('status') === 'deleted';
  let rows = db.users.filter((u) => Boolean(u.deleted_at) === deleted).map(safeUser);
  const s = q.get('search')?.toLowerCase();
  if (s) rows = rows.filter((u) => u.name.toLowerCase().includes(s) || u.email.includes(s));
  return paginate(scenario() === 'empty' ? [] : rows, q);
});
on('POST', '/users', A, ({ db, body, me }) => {
  const errs: Record<string, string[]> = {};
  if (!String(body.name ?? '').trim()) errs.name = ['Bắt buộc.'];
  if (!/^\S+@\S+\.\S+$/.test(String(body.email ?? ''))) errs.email = ['Email không hợp lệ.'];
  const dup = db.users.find((u) => u.email === String(body.email).trim().toLowerCase());
  if (dup) errs.email = [dup.deleted_at ? 'Email thuộc một tài khoản đã xóa. Khôi phục tài khoản đó ở bộ lọc Đã xóa thay vì tạo mới.' : 'Email đã được dùng.'];
  if (body.password && String(body.password).length < 8) errs.password = ['Mật khẩu tạm tối thiểu 8 ký tự.'];
  if (Object.keys(errs).length) throw apiError(422, 'Dữ liệu chưa hợp lệ.', errs);
  const temp = body.password ? String(body.password) : 'Tmp' + Math.random().toString(36).slice(2, 8) + '!';
  const u: MockUser = { id: nextId(db, 'users'), name: String(body.name).trim(), email: String(body.email).toLowerCase(), password: temp, role: body.role ?? 'researcher', is_active: true, locked_until: null, must_change_password: true, created_at: now() };
  db.users.push(u); audit(db, me!.id, 'user.create', 'user', u.id); save();
  return { user: safeUser(u), temporary_password: temp };
});
on('PATCH', '/users/:id', A, ({ db, p, body, me }) => {
  const u = liveUser(db, p[0]);
  if (u.id === me!.id && (body.is_active === false || (body.role && body.role !== 'admin'))) throw apiError(422, 'Không tự khóa hoặc tự hạ quyền tài khoản đang đăng nhập.');
  if (body.unlock) u.locked_until = null;
  Object.assign(u, { name: body.name ?? u.name, role: body.role ?? u.role, is_active: body.is_active ?? u.is_active });
  audit(db, me!.id, body.role ? 'user.role' : body.is_active === false ? 'user.lock' : 'user.update', 'user', u.id); save();
  return safeUser(u);
});
on('DELETE', '/users/:id', A, ({ db, p, me }) => {
  const u = liveUser(db, p[0]);
  if (u.id === me!.id) throw apiError(422, 'Không tự xóa tài khoản đang đăng nhập.');
  if (u.role === 'admin' && u.is_active && db.users.filter((x) => x.role === 'admin' && x.is_active && !x.deleted_at).length <= 1) throw apiError(422, 'Hệ thống phải còn ít nhất một quản trị viên đang hoạt động.');
  u.deleted_at = now(); audit(db, me!.id, 'user.delete', 'user', u.id); save();
  return null;
});
on('POST', '/users/:id/restore', A, ({ db, p, me }) => {
  const u = find(db.users, p[0], 'tài khoản');
  if (!u.deleted_at) throw apiError(422, 'Tài khoản chưa bị xóa.');
  u.deleted_at = null; audit(db, me!.id, 'user.restore', 'user', u.id); save();
  return safeUser(u);
});
on('POST', '/users/:id/reset-password', A, ({ db, p, me }) => {
  const u = liveUser(db, p[0]);
  const temp = 'Tmp' + Math.random().toString(36).slice(2, 8) + '!';
  u.password = temp; u.must_change_password = true; audit(db, me!.id, 'user.reset_password', 'user', u.id); save();
  return { temporary_password: temp };
});
on('GET', '/queues', A, () => ({
  queues: [
    { name: 'default', pending: 0, delayed: 0, reserved: 1, oldest_wait_s: null, recent: { count: 42, avg_wait_s: 1.4, p95_wait_s: 4, max_wait_s: 9, last_started_at: now() } },
    { name: 'batch', pending: 57, delayed: 0, reserved: 1, oldest_wait_s: 412, recent: { count: 200, avg_wait_s: 95.2, p95_wait_s: 380, max_wait_s: 412, last_started_at: now() } },
    { name: 'maintenance', pending: 0, delayed: 0, reserved: 0, oldest_wait_s: null, recent: { count: 6, avg_wait_s: 0.5, p95_wait_s: 1, max_wait_s: 1, last_started_at: '2026-12-03T08:10:00+07:00' } },
  ],
  failed: {
    total: scenario() === 'empty' ? 0 : 1,
    by_queue: scenario() === 'empty' ? {} : { batch: 1 },
    latest: scenario() === 'empty' ? [] : [{ id: 1, uuid: 'f-1', queue: 'batch', job: 'App\\Jobs\\RunDbscanJob', error: 'RuntimeException: Python metrics.py hết thời gian chờ (120 s)', failed_at: '2026-12-03T09:00:00+07:00' }],
  },
  checked_at: now(),
}));
on('GET', '/audit-logs', A, ({ db, q }) => {
  let rows = db.auditLogs;
  if (q.get('action')) rows = rows.filter((l) => l.action.startsWith(q.get('action')!));
  if (q.get('user_id')) rows = rows.filter((l) => l.user_id === Number(q.get('user_id')));
  if (q.get('from')) rows = rows.filter((l) => l.created_at.slice(0, 10) >= q.get('from')!);
  if (q.get('to')) rows = rows.filter((l) => l.created_at.slice(0, 10) <= q.get('to')!);
  return paginate(scenario() === 'empty' ? [] : rows, q);
});
on('GET', '/feedbacks', A, ({ db, q }) => {
  let rows = db.feedbacks;
  if (q.get('status')) rows = rows.filter((f) => f.status === q.get('status'));
  if (q.get('type')) rows = rows.filter((f) => f.type === q.get('type'));
  return paginate(scenario() === 'empty' ? [] : rows, q);
});
on('PATCH', '/feedbacks/:id', A, ({ db, p, body, me }) => {
  const f = find(db.feedbacks, p[0], 'phản hồi');
  Object.assign(f, { status: body.status ?? f.status, type: body.type ?? f.type, note: body.note !== undefined ? body.note : f.note, in_roadmap: body.in_roadmap ?? f.in_roadmap, handled_by: me!.id, handled_by_name: me!.name });
  if (f.user_id && (f.status === 'done' || f.status === 'rejected')) db.notifications.unshift({ id: nextId(db, 'notifications'), user_id: f.user_id, type: 'feedback_handled', title: `Phản hồi #${f.id} đã được xử lý`, link: '/app/thong-bao', read_at: null, created_at: now() });
  audit(db, me!.id, 'feedback.update', 'feedback', f.id); save();
  return f;
});
on('DELETE', '/feedbacks/:id', A, ({ db, p, me }) => {
  const f = find(db.feedbacks, p[0], 'phản hồi');
  db.feedbacks = db.feedbacks.filter((x) => x.id !== f.id); audit(db, me!.id, 'feedback.delete', 'feedback', f.id); save();
  return { ok: true };
});

// ---------- Thông báo ----------
on('GET', '/notifications', RA, ({ db, me, q }) => paginate(scenario() === 'empty' ? [] : db.notifications.filter((n) => n.user_id === me!.id), q));
on('GET', '/notifications/unread-count', RA, async ({ db, me }) => {
  for (const b of db.batches) await refreshBatch(db, b);
  for (const r of db.runs) await refreshRun(db, r);
  return { count: db.notifications.filter((n) => n.user_id === me!.id && !n.read_at).length };
});
on('POST', '/notifications/read-all', RA, ({ db, me }) => { db.notifications.filter((n) => n.user_id === me!.id).forEach((n) => { n.read_at ??= now(); }); save(); return { ok: true }; });
on('POST', '/notifications/:id/read', RA, ({ db, p }) => { const n = find(db.notifications, p[0], 'thông báo'); n.read_at ??= now(); save(); return n; });
on('DELETE', '/notifications', RA, ({ db, me }) => {
  const before = db.notifications.length;
  db.notifications = db.notifications.filter((n) => n.user_id !== me!.id || !n.read_at); save();
  return { deleted: before - db.notifications.length };
});
on('DELETE', '/notifications/:id', RA, ({ db, p, me }) => {
  const n = find(db.notifications, p[0], 'thông báo');
  if (n.user_id !== me!.id) throw apiError(404, 'Không tìm thấy thông báo.');
  db.notifications = db.notifications.filter((x) => x.id !== n.id); save();
  return { ok: true };
});

// ---------- Điểm vào ----------
export async function mockRequest<T>(method: HttpMethod, url: string, body?: unknown): Promise<T> {
  const sc = scenario();
  await sleep(sc === 'slow' ? 2500 : 200 + Math.random() * 250);
  const [path, query = ''] = url.split('?');
  const route = routes.find((r) => r.method === method && r.re.test(path));
  if (!route) throw apiError(404, `Không có API giả lập cho ${method} ${path}.`);
  const db = await getDb();
  const me = db.users.find((u) => u.id === db.sessionUserId) ?? null;
  if (route.auth) {
    if (!me) throw apiError(401, 'Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.');
    if (!route.auth.includes(me.role)) throw apiError(403, 'Bạn không có quyền thực hiện thao tác này.');
  }
  if (sc === 'error' && method === 'GET' && !path.startsWith('/auth')) throw apiError(500, 'Máy chủ gặp lỗi (mô phỏng ?mock=error).');
  const result = await route.h({ db, q: new URLSearchParams(query), body: (body ?? {}) as Body, p: route.re.exec(path)!.slice(1), me });
  return structuredClone(result) as T;
}

export { RESEARCHER_ID };
