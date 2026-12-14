import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense, useRef, useState } from 'react';
import { PngButton } from '../../components/PngButton';
import { Link } from 'react-router';
import { SelectField, TextField } from '../../components/Field';
import { PageHeader } from '../../components/Page';
import { Empty, Loading, QueryState } from '../../components/States';
import { METHOD_COLOR } from '../../features/charts/setup';
import { useMonths } from '../../features/map/useMapData';
import { RegionGate } from '../../features/region/RegionGate';
import { evalApi } from '../../services/api';
import type { Method } from '../../services/types';
import { fmt, fmtMonth, MAIN_METHODS, METHOD_LABEL } from '../../utils/format';
import { BatchSelect, RangeSelect } from '../public/ComparisonPage';

const AriChart = lazy(() => import('../../features/charts/AriChart'));

/** S08 - F5.4 độ ổn định theo thời gian bằng ARI giữa hai tháng liên tiếp (đã tính sẵn trong hàng đợi). */
export default function StabilityPage() {
  return <RegionGate title="Độ ổn định theo thời gian">{({ regionId, version }) => <Stability key={regionId} regionId={regionId} versionId={version.id} />}</RegionGate>;
}

function Stability({ regionId, versionId }: { regionId: number; versionId: number }) {
  const months = useMonths(regionId);
  const [method, setMethod] = useState<Method>('network');
  const [from, setFrom] = useState('2020-01');
  const [to, setTo] = useState('2024-12');
  const [th, setTh] = useState(0.3);
  const [batchId, setBatchId] = useState<number | null>(null);
  const chartRef = useRef<HTMLElement>(null);
  const q = useQuery({ queryKey: ['stability', versionId, batchId, method, from, to], queryFn: () => evalApi.stability(versionId, method, from, to, batchId), enabled: from <= to, placeholderData: (p) => p });
  return (
    <div className="page">
      <PageHeader overline="Đánh giá" title="Độ ổn định theo thời gian" code="F5.4" description="ARI so sánh bộ nhãn của hai tháng liền nhau trên cùng tập ô: gần 1 là cấu trúc vùng nước giữ nguyên, thấp là thay đổi mạnh. Giá trị đã tính sẵn sau mỗi lô, trang này chỉ đọc." />
      <div className="section-band row" style={{ alignItems: 'flex-end', marginBottom: 16 }}>
        <BatchSelect versionId={versionId} value={batchId} onChange={setBatchId} />
        <SelectField label="Phương pháp" value={method} onChange={(e) => setMethod(e.target.value as Method)}>
          {MAIN_METHODS.map((m) => <option key={m} value={m}>{METHOD_LABEL[m]}</option>)}
        </SelectField>
        {months.data && <RangeSelect months={months.data.months} from={from} to={to} onFrom={setFrom} onTo={setTo} />}
        <TextField label="Ngưỡng thay đổi mạnh" type="number" step="0.05" min="0" max="1" value={th} onChange={(e) => setTh(Number(e.target.value))} />
      </div>
      <QueryState query={q} isEmpty={(d) => !d.filter((x) => x.ari != null).length} empty={<Empty title="Chưa có ARI cho khoảng tháng này" text="ARI được tính khi lô chạy hàng loạt xong (cần kết quả của hai tháng liền nhau). Chọn lô khác hoặc tạo lô ở trang Chạy hàng loạt." />}>
        {(d) => {
          const low = d.filter((x) => x.ari != null && x.ari < th);
          return (
            <div className="grid-2 grid-main-side" style={{ alignItems: 'start' }}>
              <figure className="panel" style={{ margin: 0 }} ref={chartRef}>
                <figcaption className="panel-title"><h3 style={{ fontSize: 16 }}>ARI theo tháng · {METHOD_LABEL[method]}</h3><PngButton target={chartRef} filename={`ari-${method}`} /></figcaption>
                <Suspense fallback={<Loading />}><div style={{ height: 320 }}><AriChart rows={d} threshold={th} color={METHOD_COLOR[method]} /></div></Suspense>
              </figure>
              <section className="panel" aria-label="Tháng thay đổi mạnh">
                <h3 style={{ fontSize: 16, marginBottom: 8 }}>Tháng thay đổi mạnh ({low.length})</h3>
                {!low.length ? <p className="text-small text-muted">Không có tháng nào dưới ngưỡng {th}.</p> : (
                  <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.8, fontSize: 14 }}>
                    {low.map((x) => <li key={x.month}>{fmtMonth(x.month)}: ARI <b className="num">{fmt(x.ari, 3)}</b> · <Link to={`/app/lan-chay/${x.run_id}`}>mở bản đồ cụm</Link></li>)}
                  </ul>
                )}
                <p className="text-small text-muted" style={{ marginTop: 12 }}>Có thể đối chiếu với mùa gió: Đông Bắc (11-4), Tây Nam (5-10).</p>
              </section>
            </div>
          );
        }}
      </QueryState>
    </div>
  );
}
