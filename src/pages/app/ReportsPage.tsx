import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Checkbox, SelectField, TextField } from '../../components/Field';
import { PageHeader, Pagination } from '../../components/Page';
import { Alert, Empty, QueryState, SkeletonRows } from '../../components/States';
import { useToast } from '../../components/Toast';
import { useMonths } from '../../features/map/useMapData';
import { RegionGate } from '../../features/region/RegionGate';
import { evalApi } from '../../services/api';
import type { ApiError, Report } from '../../services/types';
import { downloadText } from '../../utils/download';
import { fmtDateTime } from '../../utils/format';
import { RangeSelect } from '../public/ComparisonPage';

const SECTIONS = [
  { id: 'metrics', label: 'Bảng chỉ số 3 phương pháp' },
  { id: 'map', label: 'Ảnh bản đồ cụm (chụp ở trình duyệt)' },
  { id: 'charts', label: 'Biểu đồ so sánh, ARI' },
  { id: 'config', label: 'Cấu hình các lần chạy' },
];

/** S09 - F5.5 xuất CSV, Excel, PNG, PDF (máy chủ tạo trong hàng đợi). */
export default function ReportsPage() {
  return <RegionGate title="Xuất báo cáo">{({ regionId }) => <Reports key={regionId} regionId={regionId} />}</RegionGate>;
}

function Reports({ regionId }: { regionId: number }) {
  const qc = useQueryClient();
  const toast = useToast();
  const months = useMonths(regionId);
  const [page, setPage] = useState(1);
  const [name, setName] = useState('Báo cáo thực tập - so sánh phương pháp');
  const [format, setFormat] = useState<Report['format']>('pdf');
  const [sections, setSections] = useState(['metrics', 'map', 'charts']);
  const [from, setFrom] = useState('2020-01');
  const [to, setTo] = useState('2024-12');
  const list = useQuery({ queryKey: ['reports', page], queryFn: () => evalApi.reports(page), refetchInterval: (q) => (q.state.data?.data.some((r) => r.status === 'queued') ? 1000 : false) });
  const create = useMutation({ mutationFn: () => evalApi.createReport({ region_id: regionId, name, format, sections, from, to }), onSuccess: () => { qc.invalidateQueries({ queryKey: ['reports'] }); toast({ tone: 'info', title: 'Đang tạo báo cáo', text: 'Báo cáo được tạo nền, tải về khi trạng thái là Sẵn sàng.' }); } });
  const download = useMutation({ mutationFn: (id: number) => evalApi.downloadReport(id), onSuccess: (f) => downloadText(f.filename, f.content, f.mime), onError: (e) => toast({ tone: 'error', title: 'Không tải được', text: (e as Error).message }) });
  const err = create.error as ApiError | null;
  const submit = (e: FormEvent) => { e.preventDefault(); create.mutate(); };
  return (
    <div className="page">
      <PageHeader overline="Đánh giá" title="Xuất báo cáo" code="F5.5" description="Chọn nội dung và định dạng; tệp được tạo nền rồi tải về qua API (có kiểm quyền). PNG bản đồ và biểu đồ được chụp ở trình duyệt rồi gửi lên để ghép vào PDF." />
      <form className="panel stack" onSubmit={submit} noValidate aria-label="Tạo báo cáo">
        <div className="grid-2">
          <TextField label="Tên báo cáo" required value={name} onChange={(e) => setName(e.target.value)} />
          <SelectField label="Định dạng" value={format} onChange={(e) => setFormat(e.target.value as Report['format'])}>
            <option value="pdf">PDF (cấu hình, bảng chỉ số, bản đồ, biểu đồ)</option><option value="xlsx">Excel</option><option value="csv">CSV</option>
          </SelectField>
        </div>
        <fieldset className="fieldset">
          <legend>Nội dung</legend>
          <div className="grid-2">{SECTIONS.map((s) => <Checkbox key={s.id} label={s.label} checked={sections.includes(s.id)} onChange={() => setSections((xs) => (xs.includes(s.id) ? xs.filter((x) => x !== s.id) : [...xs, s.id]))} />)}</div>
          {err?.errors?.sections && <span className="field-error" role="alert">{err.errors.sections[0]}</span>}
        </fieldset>
        {months.data && <RangeSelect months={months.data.months} from={from} to={to} onFrom={setFrom} onTo={setTo} />}
        {err && !err.errors && <Alert tone="danger">{err.message}</Alert>}
        <div className="row"><Button type="submit" icon="report" loading={create.isPending} disabled={from > to}>Tạo báo cáo</Button></div>
      </form>
      <h3 style={{ margin: '24px 0 12px' }}>Báo cáo đã tạo</h3>
      <QueryState query={list} loading={<SkeletonRows cols={4} />} isEmpty={(d) => !d.data.length} empty={<Empty title="Chưa có báo cáo nào" />}>
        {(d) => (
          <>
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Tên</th><th>Định dạng</th><th>Trạng thái</th><th>Tạo lúc</th><th className="actions"><span className="sr-only">Tải về</span></th></tr></thead>
              <tbody>{d.data.map((r) => (
                <tr key={r.id}>
                  <td>{r.name}</td><td className="mono">{r.format.toUpperCase()}</td>
                  <td>{r.status === 'done' ? <Badge tone="success">Sẵn sàng</Badge> : r.status === 'queued' ? <Badge tone="warning">Đang tạo</Badge> : <Badge tone="danger">Lỗi</Badge>}</td>
                  <td className="text-small">{fmtDateTime(r.created_at)}</td>
                  <td className="actions"><Button variant="secondary" compact icon="download" disabled={r.status !== 'done'} loading={download.isPending && download.variables === r.id} onClick={() => download.mutate(r.id)}>Tải về</Button></td>
                </tr>
              ))}</tbody>
            </table></div>
            <Pagination page={d.page} perPage={d.per_page} total={d.total} onChange={setPage} />
          </>
        )}
      </QueryState>
    </div>
  );
}
