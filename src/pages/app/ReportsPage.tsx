import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { Checkbox, SelectField, TextField } from '../../components/Field';
import { ConfirmDialog } from '../../components/Modal';
import { PageHeader, Pagination } from '../../components/Page';
import { Alert, Empty, QueryState, SkeletonRows } from '../../components/States';
import { useToast } from '../../components/Toast';
import { useMonths } from '../../features/map/useMapData';
import { RegionGate } from '../../features/region/RegionGate';
import { evalApi } from '../../services/api';
import type { ApiError, Report } from '../../services/types';
import { downloadBase64, downloadText } from '../../utils/download';
import { fmtDateTime } from '../../utils/format';
import { BatchSelect, RangeSelect } from '../public/ComparisonPage';

const SECTIONS = [
  { id: 'config', label: 'Cấu hình lô chạy' },
  { id: 'metrics', label: 'Bảng chỉ số theo tháng và trung bình' },
  { id: 'charts', label: 'Biểu đồ Silhouette, ARI theo tháng' },
  { id: 'map', label: 'Bản đồ cụm tháng cuối (3 phương pháp)' },
];
const SECTION_LABEL: Record<string, string> = { config: 'Cấu hình', metrics: 'Chỉ số', charts: 'Biểu đồ', map: 'Bản đồ' };
const fmtSize = (b?: number | null) => (b == null ? '' : b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);

/** S09 - F5.5 xuất CSV, Excel, PNG, PDF (máy chủ tạo trong hàng đợi). */
export default function ReportsPage() {
  return <RegionGate title="Xuất báo cáo">{({ regionId, version }) => <Reports key={regionId} regionId={regionId} versionId={version.id} />}</RegionGate>;
}

function Reports({ regionId, versionId }: { regionId: number; versionId: number }) {
  const qc = useQueryClient();
  const toast = useToast();
  const months = useMonths(regionId);
  const [page, setPage] = useState(1);
  const [name, setName] = useState('Báo cáo thực tập - so sánh phương pháp');
  const [format, setFormat] = useState<Report['format']>('pdf');
  const [sections, setSections] = useState(['config', 'metrics', 'charts', 'map']);
  const [batchId, setBatchId] = useState<number | null>(null);
  const [from, setFrom] = useState('2020-01');
  const [to, setTo] = useState('2024-12');
  const [del, setDel] = useState<Report | null>(null);
  const list = useQuery({ queryKey: ['reports', page], queryFn: () => evalApi.reports(page), refetchInterval: (q) => (q.state.data?.data.some((r) => r.status === 'queued') ? 1000 : false) });
  const create = useMutation({ mutationFn: () => evalApi.createReport({ region_id: regionId, name: name.trim().replace(/\s+/g, ' '), format, sections, from, to, batch_id: batchId }), onSuccess: () => { qc.invalidateQueries({ queryKey: ['reports'] }); toast({ tone: 'info', title: 'Đang tạo báo cáo', text: 'Báo cáo được tạo nền, tải về khi trạng thái là Sẵn sàng.' }); } });
  const remove = useMutation({
    mutationFn: (id: number) => evalApi.deleteReport(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['reports'] }); setDel(null); toast({ tone: 'success', title: 'Đã xóa báo cáo' }); },
    onError: (e) => { setDel(null); toast({ tone: 'error', title: 'Không xóa được báo cáo', text: (e as Error).message }); },
  });
  const download = useMutation({ mutationFn: (id: number) => evalApi.downloadReport(id), onSuccess: (f) => (f.encoding === 'base64' ? downloadBase64(f.filename, f.content, f.mime) : downloadText(f.filename, f.content, f.mime)), onError: (e) => toast({ tone: 'error', title: 'Không tải được', text: (e as Error).message }) });
  const err = create.error as ApiError | null;
  const submit = (e: FormEvent) => { e.preventDefault(); create.mutate(); };
  return (
    <div className="page">
      <PageHeader overline="Đánh giá" title="Xuất báo cáo" code="F5.5" description="Chọn lô chạy, nội dung và định dạng; máy chủ tạo tệp trong hàng đợi, tải về qua API có kiểm quyền. Ảnh PNG từng biểu đồ, bản đồ tải ở trang So sánh, Độ ổn định, Chi tiết lần chạy." />
      <form className="panel stack" onSubmit={submit} noValidate aria-label="Tạo báo cáo">
        <div className="grid-2">
          <TextField label="Tên báo cáo" value={name} onChange={(e) => setName(e.target.value)} maxLength={150} autoComplete="off" error={err?.errors?.name} hint="Tối đa 150 ký tự; để trống thì dùng tên mặc định." />
          <SelectField label="Định dạng" value={format} onChange={(e) => setFormat(e.target.value as Report['format'])}>
            <option value="pdf">PDF (cấu hình, bảng chỉ số, biểu đồ, bản đồ)</option><option value="xlsx">Excel (mỗi nội dung một trang tính)</option><option value="csv">CSV</option>
          </SelectField>
        </div>
        <BatchSelect versionId={versionId} value={batchId} onChange={setBatchId} />
        {err?.errors?.batch_id && <span className="field-error" role="alert">{err.message}</span>}
        <fieldset className="fieldset">
          <legend>Nội dung</legend>
          <div className="grid-2">{SECTIONS.map((s) => <Checkbox key={s.id} label={s.label} checked={sections.includes(s.id)} onChange={() => setSections((xs) => (xs.includes(s.id) ? xs.filter((x) => x !== s.id) : [...xs, s.id]))} />)}</div>
          {err?.errors?.sections && <span className="field-error" role="alert">{err.errors.sections[0]}</span>}
        </fieldset>
        {months.data && <RangeSelect months={months.data.months} from={from} to={to} onFrom={setFrom} onTo={setTo} />}
        {err && !err.errors?.sections && !err.errors?.batch_id && !err.errors?.name && <Alert tone="danger">{err.message}</Alert>}
        <div className="row"><Button type="submit" icon="report" loading={create.isPending} disabled={from > to}>Tạo báo cáo</Button></div>
      </form>
      <h3 style={{ margin: '24px 0 12px' }}>Báo cáo đã tạo</h3>
      <QueryState query={list} loading={<SkeletonRows cols={4} />} isEmpty={(d) => !d.data.length} empty={<Empty title="Chưa có báo cáo nào" />}>
        {(d) => (
          <>
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Tên</th><th>Định dạng</th><th>Nội dung</th><th>Trạng thái</th><th>Tạo lúc</th><th className="actions"><span className="sr-only">Thao tác</span></th></tr></thead>
              <tbody>{d.data.map((r) => (
                <tr key={r.id}>
                  <td>{r.name}{r.batch_id ? <div className="text-small text-muted">Lô #{r.batch_id}{r.from ? ` · ${r.from} đến ${r.to}` : ''}</div> : null}</td><td className="mono">{r.format.toUpperCase()}{r.size ? <div className="text-small text-muted">{fmtSize(r.size)}</div> : null}</td>
                  <td className="text-small">{r.sections?.map((s) => SECTION_LABEL[s] ?? s).join(', ')}</td>
                  <td>{r.status === 'done' ? <Badge tone="success">Sẵn sàng</Badge> : r.status === 'queued' ? <Badge tone="warning">Đang tạo</Badge> : <Badge tone="danger">Lỗi</Badge>}</td>
                  <td className="text-small">{fmtDateTime(r.created_at)}</td>
                  <td className="actions"><Button variant="secondary" compact icon="download" disabled={r.status !== 'done'} loading={download.isPending && download.variables === r.id} onClick={() => download.mutate(r.id)}>Tải về</Button>
                    {r.status !== 'queued' && <>{' '}<Button variant="ghost" compact iconOnly icon="trash" onClick={() => setDel(r)}>{`Xóa báo cáo ${r.name}`}</Button></>}</td>
                </tr>
              ))}</tbody>
            </table></div>
            <Pagination page={d.page} perPage={d.per_page} total={d.total} onChange={setPage} />
          </>
        )}
      </QueryState>
      <ConfirmDialog open={del != null} title={`Xóa báo cáo "${del?.name}"?`} confirmLabel="Xóa báo cáo" danger loading={remove.isPending}
        message="Xóa tệp báo cáo đã tạo. Kết quả các lần chạy không bị ảnh hưởng, có thể tạo lại báo cáo bất cứ lúc nào."
        onConfirm={() => remove.mutate(del!.id)} onClose={() => setDel(null)} />
    </div>
  );
}
