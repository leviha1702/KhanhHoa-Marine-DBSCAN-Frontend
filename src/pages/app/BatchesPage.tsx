import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { StatusBadge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Checkbox, SelectField, TextField } from '../../components/Field';
import { ConfirmDialog } from '../../components/Modal';
import { PageHeader, Pagination } from '../../components/Page';
import { Alert, Empty, QueryState, SkeletonRows } from '../../components/States';
import { useToast } from '../../components/Toast';
import { useMonths } from '../../features/map/useMapData';
import { RegionGate } from '../../features/region/RegionGate';
import { batchApi, dataApi, DEFAULT_DELTA } from '../../services/api';
import type { ApiError, Method } from '../../services/types';
import { BATCH_STATUS, fmtDateTime, fmtMonth, MAIN_METHODS, METHOD_LABEL } from '../../utils/format';

/** S06 - F4.6 chạy một cấu hình cho dải tháng × thuật toán, xử lý nền trên hàng đợi riêng. */
export default function BatchesPage() {
  return <RegionGate title="Chạy hàng loạt">{({ regionId, version }) => <Batches key={regionId} regionId={regionId} versionId={version.id} />}</RegionGate>;
}

function Batches({ regionId, versionId }: { regionId: number; versionId: number }) {
  const qc = useQueryClient();
  const toast = useToast();
  const months = useMonths(regionId);
  const [page, setPage] = useState(1);
  const [methods, setMethods] = useState<Method[]>(['baseline', 'spatial', 'network']);
  const [from, setFrom] = useState('2020-01');
  const [to, setTo] = useState('2024-12');
  const [eps, setEps] = useState(0.3);
  // N8 so sánh công bằng: mỗi thuật toán một ε (thường là ε gợi ý k-distance của chính nó).
  const [perMethod, setPerMethod] = useState(false);
  const [epsBy, setEpsBy] = useState<Partial<Record<Method, number>>>({});
  const [minPts, setMinPts] = useState(6);
  const [wx, setWx] = useState(0.5);
  const [wxNet, setWxNet] = useState(0);
  const [delta, setDelta] = useState<number | null>(DEFAULT_DELTA);
  const [networkId, setNetworkId] = useState<number | null>(null);
  const networks = useQuery({ queryKey: ['networks', regionId], queryFn: () => dataApi.networks(regionId) });
  const readyNets = (networks.data ?? []).filter((x) => x.status === 'ready');
  const usesNet = methods.some((m) => m.startsWith('network'));
  const netId = networkId ?? readyNets[0]?.id ?? null;
  const [cancelId, setCancelId] = useState<number | null>(null);
  const [delId, setDelId] = useState<number | null>(null);
  const list = useQuery({
    queryKey: ['batches', page], queryFn: () => batchApi.list(page),
    refetchInterval: (q) => (q.state.data?.data.some((b) => b.status === 'running' || b.status === 'queued') ? 1000 : false),
  });
  const create = useMutation({
    mutationFn: () => batchApi.create({ dataset_version_id: versionId, methods, month_from: from, month_to: to, eps, min_pts: minPts, w_t: 1, w_s: 1, w_x: wx, w_x_network: wxNet, network_id: usesNet ? netId : null, delta: usesNet ? delta : null,
      eps_by_method: perMethod ? Object.fromEntries(methods.map((m) => [m, epsBy[m] ?? eps])) : null }),
    onSuccess: (b) => { qc.invalidateQueries({ queryKey: ['batches'] }); toast({ tone: 'info', title: `Đã tạo lô #${b.id}: ${b.total_runs} lần chạy`, text: 'Lô chạy trên hàng đợi riêng; bạn sẽ nhận thông báo khi xong.' }); },
  });
  const cancel = useMutation({
    mutationFn: (id: number) => batchApi.cancel(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['batches'] }); setCancelId(null); toast({ tone: 'info', title: 'Đã hủy lô' }); },
    onError: (e) => { setCancelId(null); toast({ tone: 'error', title: 'Không hủy được lô', text: (e as Error).message }); },
  });
  const remove = useMutation({
    mutationFn: (id: number) => batchApi.remove(id),
    onSuccess: (r, id) => {
      qc.invalidateQueries({ queryKey: ['batches'] }); qc.invalidateQueries({ queryKey: ['runs'] }); setDelId(null);
      toast({ tone: 'success', title: `Đã xóa lô #${id}`, text: `Xóa ${r.deleted_runs} lần chạy${r.kept_runs ? `; giữ ${r.kept_runs} lần chạy lô khác đang dùng lại` : ''}.` });
    },
    onError: (e) => { setDelId(null); toast({ tone: 'error', title: 'Không xóa được lô', text: (e as Error).message }); },
  });
  const all = months.data?.months ?? [];
  const n = all.filter((m) => m >= from && m <= to).length * methods.length;
  const err = create.error as ApiError | null;
  const toggle = (m: Method) => setMethods((xs) => (xs.includes(m) ? xs.filter((x) => x !== m) : [...xs, m]));
  const submit = (e: FormEvent) => { e.preventDefault(); create.mutate(); };

  return (
    <div className="page">
      <PageHeader overline="Nghiên cứu" title="Chạy hàng loạt" code="F4.6" description="Chạy một cấu hình cho nhiều tháng và nhiều thuật toán. Lô chạy trên hàng đợi riêng (1-2 worker), lần chạy lẻ không phải chờ hết lô; lần chạy trùng tham số được dùng lại." />
      <form className="panel stack" onSubmit={submit} noValidate aria-label="Tạo lô mới">
        <div className="panel-title"><h3>Tạo lô mới</h3><span className="text-small text-muted">Mỗi người chỉ có một lô đang chạy.</span></div>
        <fieldset className="fieldset">
          <legend>Thuật toán</legend>
          <div className="row">{MAIN_METHODS.map((m) => <Checkbox key={m} label={METHOD_LABEL[m]} checked={methods.includes(m)} onChange={() => toggle(m)} />)}</div>
          {err?.errors?.methods && <span className="field-error" role="alert">{err.errors.methods[0]}</span>}
        </fieldset>
        <div className="grid-4">
          <SelectField label="Từ tháng" value={from} onChange={(e) => setFrom(e.target.value)}>{all.map((m) => <option key={m} value={m}>{fmtMonth(m)}</option>)}</SelectField>
          <SelectField label="Đến tháng" value={to} onChange={(e) => setTo(e.target.value)} error={err?.errors?.month_to ?? (from > to ? 'Phải sau tháng bắt đầu' : undefined)}>{all.map((m) => <option key={m} value={m}>{fmtMonth(m)}</option>)}</SelectField>
          <TextField label={perMethod ? 'ε mặc định' : 'ε'} type="number" step="0.01" min="0" value={eps} onChange={(e) => setEps(Number(e.target.value))} error={err?.errors?.eps} />
          <TextField label="MinPts" type="number" min="2" value={minPts} onChange={(e) => setMinPts(Number(e.target.value))} />
        </div>
        <fieldset className="fieldset">
          <legend>So sánh công bằng <span className="mono text-muted text-small">N8</span></legend>
          <Checkbox label="ε riêng cho từng thuật toán" checked={perMethod} onChange={() => setPerMethod((v) => !v)} />
          {perMethod && (
            <>
              <p className="text-small text-muted" style={{ margin: '4px 0 8px' }}>Mỗi thuật toán đo khoảng cách theo cách riêng nên ε phù hợp khác nhau. Lấy ε gợi ý (k-distance, F4.2) của từng thuật toán ở trang Cấu hình lần chạy rồi điền vào đây; cả lô vẫn là một tập so sánh.</p>
              <div className="grid-4">{methods.map((m) => (
                <TextField key={m} label={`ε ${METHOD_LABEL[m]}`} type="number" step="0.01" min="0" value={epsBy[m] ?? eps}
                  onChange={(e) => setEpsBy((x) => ({ ...x, [m]: Number(e.target.value) }))} error={err?.errors?.[`eps_by_method.${m}`]} />
              ))}</div>
              {err?.errors?.eps_by_method && <span className="field-error" role="alert">{err.errors.eps_by_method[0]}</span>}
            </>
          )}
        </fieldset>
        <div className="grid-4">
          <TextField label="Trọng số không gian" type="number" step="0.1" min="0" value={wx} onChange={(e) => setWx(Number(e.target.value))} hint="Chỉ dùng cho DBSCAN có không gian" />
          {usesNet && <TextField label="Trọng số khoảng cách (DBSCAN cải tiến)" type="number" step="0.1" min="0" value={wxNet} onChange={(e) => setWxNet(Number(e.target.value))} error={err?.errors?.w_x_network} hint="0 = chỉ theo nhiệt độ, độ mặn trên mạng lưới" />}
          {usesNet && (readyNets.length
            ? <SelectField label="Mạng lưới" value={netId ?? ''} onChange={(e) => setNetworkId(Number(e.target.value))} error={err?.errors?.network_id}>{readyNets.map((x) => <option key={x.id} value={x.id}>Mạng #{x.id}: h = {x.h}, {x.connectivity} hướng</option>)}</SelectField>
            : <Alert tone="warning">Vùng chưa có mạng lưới sẵn sàng (F3) nên chưa chạy được DBSCAN cải tiến.</Alert>)}
          {usesNet && <TextField label="Ngưỡng đồng nhất cụm Δ (DBSCAN cải tiến)" type="number" step="0.05" min="0" value={delta ?? ''} placeholder="Bỏ trống = không dùng"
            onChange={(e) => setDelta(e.target.value === '' ? null : Number(e.target.value))} error={err?.errors?.delta} hint="Bỏ trống để so với bản không có Δ" />}
        </div>
        {err && !err.errors && <Alert tone={err.status === 409 ? 'warning' : 'danger'}>{err.message}</Alert>}
        <div className="row"><Button type="submit" icon="batch" loading={create.isPending} disabled={!n || from > to || (usesNet && !readyNets.length)}>Tạo lô {n ? `(${n} lần chạy)` : ''}</Button></div>
      </form>

      <h3 style={{ margin: '24px 0 12px' }}>Các lô của bạn</h3>
      <QueryState query={list} loading={<SkeletonRows cols={6} />} isEmpty={(d) => !d.data.length} empty={<Empty title="Chưa có lô nào" text="Tạo lô đầu tiên ở trên để chạy cả 60 tháng × 3 thuật toán." />}>
        {(d) => (
          <>
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>Lô</th><th>Thuật toán</th><th>Khoảng tháng</th><th style={{ minWidth: 200 }}>Tiến độ</th><th>Trạng thái</th><th>Tạo lúc</th><th className="actions"><span className="sr-only">Thao tác</span></th></tr></thead>
                <tbody>
                  {d.data.map((b) => {
                    const pct = Math.round((b.done_runs / Math.max(1, b.total_runs)) * 100);
                    return (
                      <tr key={b.id}>
                        <td className="mono">#{b.id}</td>
                        <td>{b.methods.map((m) => METHOD_LABEL[m]).join(', ')}</td>
                        <td>{fmtMonth(b.month_from)} - {fmtMonth(b.month_to)}</td>
                        <td>
                          <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`Lô ${b.id}`}><span style={{ width: `${pct}%` }} /></div>
                          <span className="text-small text-muted num">{b.done_runs}/{b.total_runs} xong · {b.failed_runs} lỗi{b.reused_runs ? ` · ${b.reused_runs} dùng lại` : ''}</span>
                        </td>
                        <td><StatusBadge map={BATCH_STATUS} value={b.status} /></td>
                        <td className="text-small">{fmtDateTime(b.created_at)}</td>
                        <td className="actions">{b.status === 'running' || b.status === 'queued'
                          ? <Button variant="secondary" compact onClick={() => setCancelId(b.id)}>Hủy lô</Button>
                          : <Button variant="ghost" compact iconOnly icon="trash" onClick={() => setDelId(b.id)}>{`Xóa lô ${b.id}`}</Button>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination page={d.page} perPage={d.per_page} total={d.total} onChange={setPage} />
          </>
        )}
      </QueryState>
      <ConfirmDialog open={cancelId != null} title={`Hủy lô #${cancelId}?`} message="Các lần chạy đã xong vẫn được giữ; các lần chạy còn lại trong hàng đợi sẽ bị bỏ qua." confirmLabel="Hủy lô" danger
        loading={cancel.isPending} onConfirm={() => cancel.mutate(cancelId!)} onClose={() => setCancelId(null)} />
      <ConfirmDialog open={delId != null} title={`Xóa lô #${delId}?`} confirmLabel="Xóa lô" danger loading={remove.isPending}
        message="Xóa lô cùng các lần chạy và kết quả phân cụm của lô. Lần chạy mà lô khác đang dùng lại được giữ. Lô có lần chạy đã công bố thì phải hủy công bố trước. Không hoàn tác được."
        onConfirm={() => remove.mutate(delId!)} onClose={() => setDelId(null)} />
    </div>
  );
}
