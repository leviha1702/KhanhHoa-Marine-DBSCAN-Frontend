import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { StatusBadge } from '../../components/Badge';
import { Button, ButtonLink } from '../../components/Button';
import { SelectField, TextField } from '../../components/Field';
import { Modal } from '../../components/Modal';
import { PageHeader } from '../../components/Page';
import { Alert, ErrorState, Loading } from '../../components/States';
import { useToast } from '../../components/Toast';
import { RegionGate } from '../../features/region/RegionGate';
import { dataApi, DEFAULT_DELTA, runApi, templateApi, type RunInput } from '../../services/api';
import { isAvailable } from '../../services/client';
import type { ApiError, Method } from '../../services/types';
import { fmt, fmtMonth, fmtMs, fmtPct, METHOD_CODE, METHOD_LABEL, RUN_STATUS } from '../../utils/format';

const KDistanceChart = lazy(() => import('../../features/charts/KDistanceChart'));
const METHODS: Method[] = ['baseline', 'spatial', 'network', 'network_adaptive'];
/** Mẫu cấu hình (F4.9) và gợi ý k-distance (F4.2) làm ở Đ9: ẩn/khóa khi chưa có API thật. */
const CAN_TEMPLATES = isAvailable('GET', '/config-templates');
const CAN_KDIST = isAvailable('GET', '/dataset-versions/0/k-distance');
const DEFAULTS: Record<Method, Pick<RunInput, 'eps' | 'min_pts' | 'w_t' | 'w_s' | 'w_x' | 'delta'>> = {
  baseline: { eps: 0.3, min_pts: 8, w_t: 1, w_s: 1, w_x: 0, delta: null },
  spatial: { eps: 0.35, min_pts: 10, w_t: 1, w_s: 1, w_x: 0.5, delta: null },
  network: { eps: 0.25, min_pts: 5, w_t: 1, w_s: 1, w_x: 0, delta: DEFAULT_DELTA },
  network_adaptive: { eps: 0.22, min_pts: 5, w_t: 1, w_s: 1, w_x: 0, delta: DEFAULT_DELTA },
};

/** S05 - F4.1 cấu hình, F4.2 gợi ý tham số, F4.3-F4.5 chạy (qua hàng đợi). */
export default function RunConfigPage() {
  return <RegionGate title="Cấu hình và chạy">{({ regionId, version }) => <RunConfig key={regionId} regionId={regionId} versionId={version.id} />}</RegionGate>;
}

function RunConfig({ regionId, versionId }: { regionId: number; versionId: number }) {
  const [sp] = useSearchParams();
  const qc = useQueryClient();
  const toast = useToast();
  const versions = useQuery({ queryKey: ['versions', regionId], queryFn: () => dataApi.versions(regionId) });
  const networks = useQuery({ queryKey: ['networks', regionId], queryFn: () => dataApi.networks(regionId) });
  const templates = useQuery({ queryKey: ['templates'], queryFn: templateApi.list, enabled: CAN_TEMPLATES });
  const [f, setF] = useState<RunInput>({ dataset_version_id: versionId, method: 'network', month: '2023-07', network_id: null, ...DEFAULTS.network });
  useEffect(() => {
    const first = networks.data?.find((n) => n.status === 'ready');
    if (first && f.network_id == null) setF((p) => ({ ...p, network_id: first.id }));
  }, [networks.data, f.network_id]);
  const [k, setK] = useState(4);
  const [showK, setShowK] = useState(false);
  const [saveOpen, setSaveOpen] = useState(false);
  const [tplName, setTplName] = useState('');
  const [tplErr, setTplErr] = useState('');
  const [runId, setRunId] = useState<number | null>(null);
  const [templateId, setTemplateId] = useState<number | null>(null);

  const fromRun = Number(sp.get('tu-lan-chay')) || null;
  const fromTpl = Number(sp.get('mau')) || null;
  const source = useQuery({ queryKey: ['run', fromRun], queryFn: () => runApi.get(fromRun!), enabled: fromRun != null });
  useEffect(() => { if (source.data) { const r = source.data; setF({ dataset_version_id: r.dataset_version_id, method: r.method, month: r.month, eps: r.eps, min_pts: r.min_pts, w_t: r.w_t, w_s: r.w_s, w_x: r.w_x, network_id: r.network_id, delta: r.delta ?? null }); } }, [source.data]);
  useEffect(() => { const t = templates.data?.find((x) => x.id === fromTpl); if (t) { setF((p) => ({ ...p, method: t.method, ...t.params, delta: t.params.delta ?? null })); setTemplateId(t.id); } }, [templates.data, fromTpl]);

  const active = versions.data?.find((v) => v.is_active);
  const version = versions.data?.find((v) => v.id === f.dataset_version_id) ?? active;
  const months: string[] = [];
  if (version) { for (let y = Number(version.period_from.slice(0, 4)); y <= Number(version.period_to.slice(0, 4)); y++) for (let m = 1; m <= 12; m++) { const s = `${y}-${String(m).padStart(2, '0')}`; if (s >= version.period_from && s <= version.period_to) months.push(s); } }
  const isNet = f.method.startsWith('network');
  const readyNets = (networks.data ?? []).filter((n) => n.status === 'ready');

  const kdMethod = { method: f.method, w_t: f.w_t, w_s: f.w_s, w_x: f.w_x, network_id: isNet ? f.network_id : null };
  const kd = useQuery({ queryKey: ['kdist', f.dataset_version_id, f.month, k, kdMethod], queryFn: () => dataApi.kDistance(f.dataset_version_id, f.month, k, kdMethod), enabled: showK && (!isNet || f.network_id != null) });
  const create = useMutation({
    mutationFn: () => runApi.create({ ...f, network_id: isNet ? f.network_id : null, delta: isNet ? f.delta ?? null : null, template_id: templateId }),
    onSuccess: (r) => {
      setRunId(r.id); qc.invalidateQueries({ queryKey: ['runs'] });
      toast(r.reused
        ? { tone: 'info', title: `Dùng lại lần chạy #${r.id}`, text: 'Cùng tham số, phiên bản dữ liệu và phiên bản thuật toán đã chạy xong nên không chạy lại.' }
        : { tone: 'info', title: `Đã đưa lần chạy #${r.id} vào hàng đợi`, text: 'Bạn có thể rời trang, kết quả vẫn được lưu.' });
    },
  });
  const saveTpl = useMutation({
    mutationFn: () => templateApi.create({ name: tplName.trim().replace(/\s+/g, ' '), method: f.method, params: { eps: f.eps, min_pts: f.min_pts, w_t: f.w_t, w_s: f.w_s, w_x: f.w_x, network_id: isNet ? f.network_id : null, delta: isNet ? f.delta ?? null : null } }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['templates'] }); setSaveOpen(false); setTplName(''); toast({ tone: 'success', title: 'Đã lưu mẫu cấu hình' }); },
  });
  const run = useQuery({ queryKey: ['run', runId], queryFn: () => runApi.get(runId!), enabled: runId != null, refetchInterval: (q) => (q.state.data && ['queued', 'running'].includes(q.state.data.status) ? 1000 : false) });
  const errs = (create.error as ApiError | null)?.errors ?? {};
  const set = <K extends keyof RunInput>(key: K, v: RunInput[K]) => setF((p) => ({ ...p, [key]: v }));
  const submit = (e: FormEvent) => { e.preventDefault(); create.mutate(); };

  if (versions.isPending) return <div className="page"><Loading /></div>;
  if (versions.isError) return <div className="page"><ErrorState error={versions.error} onRetry={() => versions.refetch()} /></div>;

  return (
    <div className="page">
      <PageHeader overline="Nghiên cứu" title="Cấu hình và chạy" code="F4.1-F4.5" description="Mỗi lần chạy được đưa vào hàng đợi và xử lý nền; bạn không phải chờ trang tải. Kết quả và chỉ số tự lưu vào lịch sử."
        actions={<ButtonLink variant="secondary" to="/app/lo" icon="batch">Chạy hàng loạt</ButtonLink>} />
      {fromRun && source.data && <Alert tone="info">Đã chép cấu hình từ lần chạy <Link to={`/app/lan-chay/${fromRun}`}>#{fromRun}</Link>. Chỉnh rồi bấm Chạy.</Alert>}
      <div className="grid-2" style={{ marginTop: 16, alignItems: 'start' }}>
        <form className="panel stack" onSubmit={submit} noValidate aria-label="Cấu hình lần chạy">
          <div className="panel-title"><h3>Cấu hình</h3>
            {CAN_TEMPLATES && <SelectField label="Dùng mẫu" className="hide-sm" value="" onChange={(e) => { const t = templates.data?.find((x) => x.id === Number(e.target.value)); if (t) { setF((p) => ({ ...p, method: t.method, ...t.params, network_id: t.params.network_id ?? p.network_id, delta: t.params.delta ?? null })); setTemplateId(t.id); } }}>
              <option value="">{templates.isPending ? 'Đang tải...' : templates.data?.length ? 'Chọn mẫu cấu hình' : 'Chưa có mẫu'}</option>
              {templates.data?.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </SelectField>}
          </div>
          <div className="grid-2">
            <SelectField label="Phiên bản dữ liệu" value={f.dataset_version_id} onChange={(e) => set('dataset_version_id', Number(e.target.value))}>
              {versions.data.filter((v) => v.status === 'ready').map((v) => <option key={v.id} value={v.id}>{v.code}{v.is_active ? ' (đang dùng)' : ''}</option>)}
            </SelectField>
            <SelectField label="Tháng" value={f.month} onChange={(e) => set('month', e.target.value)} error={errs.month}>
              {months.map((m) => <option key={m} value={m}>{fmtMonth(m)}</option>)}
            </SelectField>
          </div>
          <fieldset className="fieldset">
            <legend>Thuật toán</legend>
            <div style={{ display: 'grid', gap: 8, marginTop: 4 }}>
              {METHODS.map((m) => (
                <label key={m} className="check"><input type="radio" name="method" value={m} checked={f.method === m} onChange={() => setF((p) => ({ ...p, method: m, ...DEFAULTS[m] }))} />
                  {METHOD_LABEL[m]} <span className="text-small text-muted mono">{METHOD_CODE[m]}</span></label>
              ))}
            </div>
          </fieldset>
          {isNet && (readyNets.length ? (
            <SelectField label="Mạng lưới (h, kiểu lân cận)" value={f.network_id ?? ''} onChange={(e) => set('network_id', Number(e.target.value))} error={errs.network_id} hint="Ứng viên láng giềng là các ô đi được trong h bước trên mạng lưới.">
              {readyNets.map((n) => <option key={n.id} value={n.id}>Mạng #{n.id}: h = {n.h}, lân cận {n.connectivity} hướng</option>)}
            </SelectField>
          ) : <Alert tone="warning">Vùng chưa có mạng lưới sẵn sàng. Quản trị viên cần dựng mạng lưới (F3) trước khi chạy DBSCAN cải tiến.</Alert>)}
          <div className="grid-2">
            <TextField label="ε (bán kính)" type="number" step="0.01" min="0" required value={f.eps} onChange={(e) => set('eps', Number(e.target.value))} error={errs.eps} />
            <TextField label="MinPts (tính cả điểm đang xét)" type="number" step="1" min="2" required value={f.min_pts} onChange={(e) => set('min_pts', Number(e.target.value))} error={errs.min_pts} />
          </div>
          <div className="grid-3">
            <TextField label="Trọng số nhiệt độ" type="number" step="0.1" min="0" value={f.w_t} onChange={(e) => set('w_t', Number(e.target.value))} error={errs.w_t} />
            <TextField label="Trọng số độ mặn" type="number" step="0.1" min="0" value={f.w_s} onChange={(e) => set('w_s', Number(e.target.value))} error={errs.w_s} />
            <TextField label="Trọng số không gian" type="number" step="0.1" min="0" value={f.w_x} onChange={(e) => set('w_x', Number(e.target.value))} error={errs.w_x} disabled={f.method === 'baseline'} hint={f.method === 'baseline' ? 'Không dùng cho DBSCAN nền' : undefined} />
          </div>
          {isNet && (
            <TextField label="Ngưỡng đồng nhất cụm Δ" type="number" step="0.05" min="0" value={f.delta ?? ''} placeholder="Bỏ trống = không dùng"
              onChange={(e) => set('delta', e.target.value === '' ? null : Number(e.target.value))} error={errs.delta}
              hint={`Một ô chỉ vào cụm khi nhiệt độ, độ mặn (chuẩn hóa) lệch trung bình cụm không quá Δ; cụm kề nhau có trung bình gần nhau được gộp. Chống việc cả vùng biển nối thành 1 cụm. Gợi ý ${fmt(DEFAULT_DELTA, 1)}.`} />
          )}
          {create.isError && !Object.keys(errs).length && <Alert tone="danger">{(create.error as Error).message}</Alert>}
          <div className="row">
            <Button type="submit" icon="run" loading={create.isPending} disabled={isNet && !readyNets.length}>Chạy</Button>
            <Button variant="secondary" icon="search" onClick={() => setShowK(true)} disabled={!CAN_KDIST} title={CAN_KDIST ? undefined : 'Gợi ý k-distance (F4.2) làm ở đợt sau'}>Gợi ý tham số</Button>
            {CAN_TEMPLATES && <Button variant="ghost" icon="template" onClick={() => { saveTpl.reset(); setTplErr(''); setSaveOpen(true); }}>Lưu thành mẫu</Button>}
          </div>
        </form>

        <div className="stack">
          {runId != null && (
            <section className="panel" aria-live="polite" aria-label="Trạng thái lần chạy">
              <div className="panel-title"><h3>Lần chạy #{runId}</h3>{run.data && <StatusBadge map={RUN_STATUS} value={run.data.status} />}</div>
              {run.isPending ? <Loading /> : run.data!.status === 'done' ? (
                <>
                  {run.data!.message && <Alert tone="warning">{run.data!.message}</Alert>}
                  <dl className="kv">
                    <dt>Số cụm</dt><dd>{run.data!.n_clusters}</dd>
                    <dt>Tỷ lệ nhiễu</dt><dd>{fmtPct(run.data!.noise_ratio)}</dd>
                    <dt>Silhouette</dt><dd>{fmt(run.data!.silhouette, 3)}</dd>
                    <dt>Davies-Bouldin</dt><dd>{fmt(run.data!.davies_bouldin, 3)}</dd>
                    <dt>Số mảnh không gian</dt><dd>{fmt(run.data!.spatial_fragments, 2)}</dd>
                    <dt>Độ lệch trong cụm</dt><dd>{fmt(run.data!.within_cluster_sd, 2)}</dd>
                    <dt>Cụm lớn nhất</dt><dd>{fmtPct(run.data!.largest_cluster_ratio)}</dd>
                    <dt>Thời gian chạy</dt><dd>{fmtMs(run.data!.runtime_ms)}</dd>
                  </dl>
                  <div className="row" style={{ marginTop: 12 }}><ButtonLink to={`/app/lan-chay/${runId}`}>Xem bản đồ cụm</ButtonLink></div>
                </>
              ) : run.data!.status === 'failed' ? (
                <Alert tone="danger">{run.data!.message ?? 'Lần chạy bị lỗi. Kiểm tra tham số rồi chạy lại.'}</Alert>
              ) : (
                <div className="stack">
                  <div className="progress" aria-hidden="true"><span style={{ width: run.data!.status === 'queued' ? '15%' : '60%' }} /></div>
                  <p className="text-small text-muted">{run.data!.status === 'queued' ? 'Đang chờ worker lấy job trong hàng đợi...' : 'Worker đang chạy thuật toán và tính chỉ số...'}</p>
                </div>
              )}
            </section>
          )}
          {showK && (
            <section className="panel" aria-label="Gợi ý tham số">
              <div className="panel-title"><h3>Gợi ý tham số <span className="text-muted mono" style={{ fontSize: 13 }}>F4.2</span></h3>
                <Button variant="ghost" compact iconOnly icon="close" onClick={() => setShowK(false)}>Đóng gợi ý</Button></div>
              <div className="row" style={{ alignItems: 'flex-end', marginBottom: 12 }}>
                <TextField label="k (láng giềng thứ k)" type="number" min="2" max="20" value={k} onChange={(e) => setK(Math.max(2, Number(e.target.value)))} />
                <p className="text-small text-muted">Tháng {fmtMonth(f.month)}, {METHOD_LABEL[f.method]}: {f.method === 'baseline' ? '(nhiệt độ, độ mặn) đã chuẩn hóa' : f.method === 'spatial' ? '(nhiệt độ, độ mặn, vĩ độ, kinh độ) có trọng số' : 'khoảng cách D trên ứng viên h bước của mạng lưới'}.</p>
              </div>
              {kd.isPending ? <Loading label="Đang tính k-distance..." /> : kd.isError ? <ErrorState error={kd.error} onRetry={() => kd.refetch()} /> : (
                <>
                  <Suspense fallback={<Loading />}><div style={{ height: 240 }}><KDistanceChart distances={kd.data!.distances} eps={kd.data!.suggested_eps} k={k} /></div></Suspense>
                  <div className="row-between" style={{ marginTop: 12 }}>
                    <span>ε gợi ý tại điểm gãy: <b className="num">{fmt(kd.data!.suggested_eps)}</b> · MinPts gợi ý: <b>{k}</b></span>
                    <Button variant="secondary" compact onClick={() => setF((p) => ({ ...p, eps: kd.data!.suggested_eps, min_pts: k }))}>Dùng giá trị gợi ý</Button>
                  </div>
                </>
              )}
            </section>
          )}
          {runId == null && !showK && (
            <section className="section-band text-small text-long">
              <p><b>Gợi ý:</b> DBSCAN cải tiến chỉ mở rộng cụm qua các ô biển kề nhau trên mạng lưới, nên cụm luôn liền khối và không vượt qua đất liền. Dùng <b>Gợi ý tham số</b> để chọn ε tại điểm gãy của đồ thị k-distance.</p>
            </section>
          )}
        </div>
      </div>

      <Modal open={saveOpen} title="Lưu thành mẫu cấu hình" onClose={() => setSaveOpen(false)}
        actions={<><Button variant="secondary" onClick={() => setSaveOpen(false)}>Hủy</Button><Button type="submit" form="tpl-form" loading={saveTpl.isPending}>Lưu mẫu</Button></>}>
        <form id="tpl-form" className="stack" onSubmit={(e) => { e.preventDefault(); if (!tplName.trim()) setTplErr('Vui lòng nhập tên mẫu.'); else saveTpl.mutate(); }} noValidate>
          <TextField label="Tên mẫu" required value={tplName} onChange={(e) => { setTplName(e.target.value); setTplErr(''); }} error={tplErr || ((saveTpl.error as ApiError | null)?.errors?.name ?? (saveTpl.error as ApiError | null)?.message)} maxLength={100} autoComplete="off" placeholder="Ví dụ DBSCAN mạng lưới - mùa khô" hint="Tối đa 100 ký tự, không trùng tên mẫu khác của bạn." data-autofocus />
          <p className="text-small text-muted">{METHOD_LABEL[f.method]} · ε = {f.eps} · MinPts = {f.min_pts} · trọng số {f.w_t}/{f.w_s}/{f.w_x}{isNet && f.delta != null ? ` · Δ = ${f.delta}` : ''}</p>
        </form>
      </Modal>
    </div>
  );
}
