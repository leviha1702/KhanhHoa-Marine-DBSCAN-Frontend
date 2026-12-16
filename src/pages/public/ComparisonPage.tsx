import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router';
import { SelectField } from '../../components/Field';
import { PageHeader } from '../../components/Page';
import { Alert, Empty, ErrorState, Loading, QueryState } from '../../components/States';
import { Tabs } from '../../components/Tabs';
import type { MetricKey } from '../../features/charts/ComparisonCharts';
import { RegionGate } from '../../features/region/RegionGate';
import { useMonths, useRegions } from '../../features/map/useMapData';
import { evalApi, publicApi } from '../../services/api';
import type { Comparison, ComparisonBatch, ComparisonRow, Method } from '../../services/types';
import { fmt, fmtMonth, fmtMs, fmtPct, METHOD_LABEL } from '../../utils/format';

const Charts = lazy(() => import('../../features/charts/ComparisonCharts'));

/**
 * Bộ tiêu chí so sánh chốt 2026-12-14 (đọc cùng nhau, không chọn một chỉ số sau khi thấy kết quả).
 * Silhouette, Davies-Bouldin chỉ đo trên nhiệt độ, độ mặn nên thiên về phương pháp không ràng buộc không gian;
 * độ lệch trong cụm và cụm lớn nhất cho thấy khi một phương pháp gộp gần như cả vùng thành một cụm.
 */
const METRICS: { key: MetricKey; label: string; better: 'high' | 'low' | 'one' | null; fmt: (v: number | null) => string }[] = [
  { key: 'silhouette', label: 'Silhouette', better: 'high', fmt: (v) => fmt(v, 3) },
  { key: 'davies_bouldin', label: 'Davies-Bouldin', better: 'low', fmt: (v) => fmt(v, 3) },
  { key: 'within_cluster_sd', label: 'Độ lệch trong cụm', better: 'low', fmt: (v) => fmt(v, 2) },
  { key: 'largest_cluster_ratio', label: 'Cụm lớn nhất (% số ô)', better: null, fmt: (v) => fmtPct(v) },
  { key: 'noise_ratio', label: 'Tỷ lệ nhiễu', better: 'low', fmt: (v) => fmtPct(v) },
  { key: 'spatial_fragments', label: 'Số mảnh không gian / cụm', better: 'one', fmt: (v) => fmt(v, 2) },
  { key: 'n_clusters', label: 'Số cụm', better: null, fmt: (v) => fmt(v, 1) },
  { key: 'runtime_ms', label: 'Thời gian chạy', better: 'low', fmt: (v) => fmtMs(v) },
];
const BETTER_TEXT = { high: 'cao hơn tốt hơn', low: 'thấp hơn tốt hơn', one: 'gần 1 tốt hơn (1 = liền khối)' };

function best(rows: ComparisonRow[], key: MetricKey, better: 'high' | 'low' | 'one' | null) {
  if (!better) return null;
  const vals = rows.map((r) => r[key]).filter((v): v is number => v != null);
  if (!vals.length) return null;
  return better === 'high' ? Math.max(...vals) : better === 'low' ? Math.min(...vals) : vals.reduce((a, b) => (Math.abs(b - 1) < Math.abs(a - 1) ? b : a));
}

export function ComparisonView({ data }: { data: Comparison }) {
  const [metric, setMetric] = useState<MetricKey>('silhouette');
  return (
    <div className="stack">
      <div className="table-wrap">
        <table className="table">
          <caption className="sr-only">Bảng so sánh 3 phương pháp theo chỉ số, giá trị tốt nhất in đậm</caption>
          <thead><tr><th scope="col">Chỉ số</th>{data.rows.map((r) => <th key={r.method} scope="col" className="num">{METHOD_LABEL[r.method]}</th>)}</tr></thead>
          <tbody>
            {METRICS.map((m) => {
              const b = best(data.rows, m.key, m.better);
              return (
                <tr key={m.key}>
                  <th scope="row" style={{ background: 'transparent', fontWeight: 400 }}>{m.label}{m.better && <span className="text-small text-muted"> · {BETTER_TEXT[m.better]}</span>}</th>
                  {data.rows.map((r) => <td key={r.method} className={`num${b != null && r[m.key] === b ? ' best' : ''}`}>{m.fmt(r[m.key] ?? null)}{b != null && r[m.key] === b && <span className="sr-only"> (tốt nhất)</span>}</td>)}
                </tr>
              );
            })}
            <tr><th scope="row" style={{ background: 'transparent', fontWeight: 400 }}>Số tháng có kết quả</th>{data.rows.map((r) => <td key={r.method} className="num">{r.months}</td>)}</tr>
          </tbody>
        </table>
      </div>
      <p className="text-small text-muted text-long">
        Đọc các chỉ số cùng nhau. Silhouette và Davies-Bouldin chỉ đo trên nhiệt độ, độ mặn nên có lợi cho phương pháp không ràng buộc không gian:
        hai vùng nước giống nhau nhưng nằm xa nhau bị tách thành hai cụm thì bị trừ điểm. Cụm lớn nhất gần 100% nghĩa là gần như cả vùng là một cụm;
        khi đó độ lệch trong cụm cao và Silhouette có thể không xác định. Ô trống (-) là lần chạy trước ngày 14/12/2026, chưa có chỉ số này.
      </p>
      <Tabs label="Chỉ số trên biểu đồ" value={metric} onChange={setMetric} compact items={METRICS.map((m) => ({ id: m.key, label: m.label }))} />
      <Suspense fallback={<Loading label="Đang tải biểu đồ..." />}><Charts data={data} metric={metric} metricLabel={METRICS.find((m) => m.key === metric)!.label} /></Suspense>
    </div>
  );
}

/** ε của lô: một giá trị, hoặc ε riêng từng thuật toán (N8). */
const epsLabel = (p: ComparisonBatch['params']) => {
  if (!p) return 'ε ?';
  const by = p.eps_by_method;
  return by && Object.keys(by).length ? `ε ${Object.entries(by).map(([m, e]) => `${METHOD_LABEL[m as Method] ?? m} ${fmt(e)}`).join(' / ')}` : `ε ${fmt(p.eps)}`;
};

export const batchLabel = (b: ComparisonBatch) =>
  `Lô #${b.id} · ${b.month_from ? fmtMonth(b.month_from) : '?'}-${b.month_to ? fmtMonth(b.month_to) : '?'} · ${epsLabel(b.params)} · MinPts ${b.params?.min_pts ?? '?'}${b.user_name ? ` · ${b.user_name}` : ''}`;

/** Chọn lô làm tập so sánh (F5.2-F5.4); trống = lô xong gần nhất. */
export function BatchSelect({ versionId, value, onChange }: { versionId: number; value: number | null; onChange: (id: number | null) => void }) {
  const q = useQuery({ queryKey: ['comparison-batches', versionId], queryFn: () => evalApi.comparisonBatches(versionId) });
  return (
    <SelectField label="Tập so sánh (lô chạy hàng loạt)" value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)} disabled={!q.data?.length}>
      <option value="">{q.isPending ? 'Đang tải...' : q.data?.length ? 'Lô xong gần nhất' : 'Chưa có lô nào'}</option>
      {q.data?.map((b) => <option key={b.id} value={b.id}>{batchLabel(b)}</option>)}
    </SelectField>
  );
}

export function BatchInfo({ batch }: { batch: ComparisonBatch }) {
  const p = batch.params;
  return (
    <Alert tone="info">
      Đang so sánh <b>{batchLabel(batch)}</b>{p ? ` · trọng số T/S ${p.w_t}/${p.w_s}, không gian ${p.w_x}, khoảng cách F4.5 ${p.w_x_network ?? 0}, Δ ${p.delta != null ? fmt(p.delta, 2) : 'không dùng'}` : ''}
      {batch.network_id ? ` · mạng lưới #${batch.network_id}` : ''}. Chỉ số đọc từ kết quả đã lưu, không chạy lại thuật toán.
    </Alert>
  );
}

export function RangeSelect({ months, from, to, onFrom, onTo }: { months: string[]; from: string; to: string; onFrom: (v: string) => void; onTo: (v: string) => void }) {
  return (
    <div className="row" style={{ alignItems: 'flex-end' }}>
      <SelectField label="Từ tháng" value={from} onChange={(e) => onFrom(e.target.value)} error={from > to ? 'Phải trước tháng kết thúc' : undefined}>
        {months.map((m) => <option key={m} value={m}>{fmtMonth(m)}</option>)}
      </SelectField>
      <SelectField label="Đến tháng" value={to} onChange={(e) => onTo(e.target.value)}>
        {months.map((m) => <option key={m} value={m}>{fmtMonth(m)}</option>)}
      </SelectField>
    </div>
  );
}

/** S03 - F5.2, F5.3. internal=false: trang công khai chỉ đọc bản công bố. */
export default function ComparisonPage({ internal = false }: { internal?: boolean }) {
  if (internal) return <RegionGate title="So sánh phương pháp">{({ regionId, version }) => <ComparisonBody key={regionId} internal regionId={regionId} versionId={version.id} />}</RegionGate>;
  return <ComparisonBody internal={false} />;
}

function ComparisonBody({ internal, regionId: fixedRegion, versionId }: { internal: boolean; regionId?: number; versionId?: number }) {
  const regions = useRegions();
  const [picked, setPicked] = useState<number | null>(null);
  const regionId = fixedRegion ?? picked ?? regions.data?.[0]?.id ?? null;
  const months = useMonths(regionId);
  const all = months.data?.months ?? [];
  const [from, setFrom] = useState('2020-01');
  const [to, setTo] = useState('2024-12');
  const [batchId, setBatchId] = useState<number | null>(null);
  const q = useQuery({
    queryKey: ['comparison', internal, regionId, versionId, batchId, from, to],
    queryFn: () => (internal ? evalApi.comparison(versionId!, from, to, batchId) : publicApi.comparison(regionId!, from, to)),
    enabled: (internal ? versionId != null : regionId != null) && from <= to,
    placeholderData: (p) => p,
  });
  const body = (
    <>
      <PageHeader overline={internal ? 'Đánh giá' : 'Công khai'} title="So sánh phương pháp" code="F5.2 · F5.3"
        description={internal ? 'Chỉ số của các phương pháp trong một lô chạy hàng loạt (cùng cấu hình cho mọi tháng) trên phiên bản dữ liệu đang dùng; chỉ đọc chỉ số đã lưu, không chạy lại thuật toán.' : 'Chỉ số của các kết quả đã công bố. Silhouette càng cao càng tốt, Davies-Bouldin càng thấp càng tốt, số mảnh không gian bằng 1 nghĩa là mỗi cụm liền một khối.'} />
      <div className="section-band row" style={{ marginBottom: 16, alignItems: 'flex-end' }}>
        {!internal && (
          <SelectField label="Vùng" value={regionId ?? ''} onChange={(e) => setPicked(Number(e.target.value))} disabled={!regions.data?.length}>
            {regions.data?.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </SelectField>
        )}
        {internal && versionId != null && <BatchSelect versionId={versionId} value={batchId} onChange={setBatchId} />}
        {all.length ? <RangeSelect months={all} from={from} to={to} onFrom={setFrom} onTo={setTo} /> : <span className="skeleton" style={{ display: 'block', width: 240 }} />}
      </div>
      {!internal && (regions.isError || months.isError) ? <ErrorState error={regions.error ?? months.error} onRetry={() => { regions.refetch(); months.refetch(); }} />
        : regions.data && !regions.data.length ? <Empty title="Chưa có vùng nào được công bố" /> : (
        <QueryState query={q} isEmpty={(d) => !d.rows.length} empty={internal
          ? <Empty title={q.data?.batch ? 'Lô này không có kết quả trong khoảng tháng đã chọn' : 'Chưa có lô nào chạy xong'} text={<>So sánh dùng kết quả của một lô chạy hàng loạt. <Link to="/app/lo">Tạo lô ở trang Chạy hàng loạt</Link>.</>} />
          : <Empty title="Chưa có kết quả trong khoảng tháng này" text="Chọn khoảng tháng khác hoặc chờ quản trị viên công bố kết quả." />}>
          {(d) => <div className="stack">{internal && d.batch && <BatchInfo batch={d.batch} />}<ComparisonView data={d} /></div>}
        </QueryState>
      )}
    </>
  );
  return <div className="page">{body}</div>;
}
