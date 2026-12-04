import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { lazy, Suspense, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { SelectField, TextField } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { ConfirmDialog, Modal } from '../../components/Modal';
import { PageHeader } from '../../components/Page';
import { Alert, Empty, Loading, QueryState, SkeletonRows } from '../../components/States';
import { useToast } from '../../components/Toast';
import { dataApi } from '../../services/api';
import type { ApiError, DatasetVersion, Region } from '../../services/types';
import { fmt, fmtDateTime, fmtInt, fmtMonth } from '../../utils/format';

const BBoxPreview = lazy(() => import('../../features/map/BBoxPreview'));

function RegionForm({ region, onClose }: { region: Region | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [v, setV] = useState({ name: region?.name ?? '', lat_min: region?.lat_min ?? 10.5, lat_max: region?.lat_max ?? 13.5, lon_min: region?.lon_min ?? 108.8333, lon_max: region?.lon_max ?? 111.5 });
  const locked = Boolean(region?.has_data);
  const m = useMutation({
    mutationFn: () => (region ? dataApi.updateRegion(region.id, v) : dataApi.createRegion(v)),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['regions'] }); qc.invalidateQueries({ queryKey: ['public', 'regions'] }); toast({ tone: 'success', title: region ? 'Đã lưu vùng' : 'Đã tạo vùng' }); onClose(); },
  });
  const e = (m.error as ApiError | null)?.errors ?? {};
  const num = (k: keyof typeof v) => (ev: { target: { value: string } }) => setV({ ...v, [k]: Number(ev.target.value) });
  const submit = (ev: FormEvent) => { ev.preventDefault(); m.mutate(); };
  return (
    <Modal open title={region ? `Sửa vùng ${region.name}` : 'Khai báo vùng nghiên cứu'} onClose={onClose} wide
      actions={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button type="submit" form="region-form" loading={m.isPending}>{region ? 'Lưu' : 'Xác nhận và lưu'}</Button></>}>
      <form id="region-form" className="stack" onSubmit={submit} noValidate>
        {locked && <Alert tone="info">Vùng đã có dữ liệu: chỉ sửa được tên, không sửa tọa độ.</Alert>}
        {m.isError && !Object.keys(e).length && <Alert tone="danger">{(m.error as Error).message}</Alert>}
        <TextField label="Tên vùng" required value={v.name} onChange={(ev) => setV({ ...v, name: ev.target.value })} error={e.name} data-autofocus />
        <div className="grid-4">
          <TextField label="Vĩ độ min (°N)" type="number" step="0.0001" value={v.lat_min} onChange={num('lat_min')} disabled={locked} />
          <TextField label="Vĩ độ max (°N)" type="number" step="0.0001" value={v.lat_max} onChange={num('lat_max')} disabled={locked} error={e.lat_max} />
          <TextField label="Kinh độ min (°E)" type="number" step="0.0001" value={v.lon_min} onChange={num('lon_min')} disabled={locked} />
          <TextField label="Kinh độ max (°E)" type="number" step="0.0001" value={v.lon_max} onChange={num('lon_max')} disabled={locked} error={e.lon_max} />
        </div>
        <Suspense fallback={<Loading />}><BBoxPreview latMin={v.lat_min} latMax={v.lat_max} lonMin={v.lon_min} lonMax={v.lon_max} /></Suspense>
        <p className="text-small text-muted">Kiểm tra khung vùng trên bản đồ trước khi lưu. Mô tả vùng chưa lưu được ở v1 (giữ đúng ERD).</p>
      </form>
    </Modal>
  );
}

function Versions({ region }: { region: Region }) {
  const qc = useQueryClient();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [code, setCode] = useState('');
  const [del, setDel] = useState<DatasetVersion | null>(null);
  const [dl, setDl] = useState({ from: '2020-01', to: '2024-12' });
  const versions = useQuery({ queryKey: ['versions', region.id], queryFn: () => dataApi.versions(region.id), refetchInterval: (q) => (q.state.data?.some((x) => x.status === 'importing') ? 1000 : false) });
  const inv = () => { qc.invalidateQueries({ queryKey: ['versions'] }); qc.invalidateQueries({ queryKey: ['regions'] }); };
  const upload = useMutation({ mutationFn: (f: File) => dataApi.upload(region.id, { file_name: f.name, size: f.size, code }), onSuccess: () => { inv(); toast({ tone: 'info', title: 'Đã tải tệp lên, đang nhập', text: 'Hệ thống kiểm cột, loại ô đất liền và giá trị thiếu rồi ghi vào CSDL.' }); } });
  const activate = useMutation({ mutationFn: dataApi.activateVersion, onSuccess: () => { inv(); toast({ tone: 'success', title: 'Đã kích hoạt phiên bản dữ liệu' }); } });
  const remove = useMutation({ mutationFn: (id: number) => dataApi.deleteVersion(id), onSuccess: () => { inv(); setDel(null); toast({ tone: 'success', title: 'Đã xóa phiên bản' }); }, onError: (e) => { setDel(null); toast({ tone: 'error', title: 'Không xóa được', text: (e as Error).message }); } });
  const download = useMutation({ mutationFn: () => dataApi.download(region.id, { month_from: dl.from, month_to: dl.to }) });
  const pick = (f: File | undefined) => { if (f) upload.mutate(f); };
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files[0]); };
  const upErr = upload.error as ApiError | null;
  return (
    <div className="stack">
      <div className="grid-2" style={{ alignItems: 'start' }}>
        <section className="panel stack" aria-label="Nhập dữ liệu CSV">
          <h3 style={{ fontSize: 16 }}>Nhập CSV <span className="mono text-muted" style={{ fontSize: 13 }}>F2.3 · F2.4</span></h3>
          <TextField label="Mã phiên bản (tùy chọn)" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Ví dụ GLORYS12V1-2020-2024" />
          <div className={`dropzone${over ? ' is-over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop} onClick={() => input.current?.click()}>
            <Icon name="upload" size={24} />
            <p style={{ marginTop: 8 }}><b>Kéo thả tệp CSV vào đây</b> hoặc <button type="button" className="btn btn-ghost btn-compact" onClick={(e) => { e.stopPropagation(); input.current?.click(); }}>chọn tệp</button></p>
            <p className="text-small text-muted">Cột: time, row, col, latitude, longitude, thetao, so, uo, vo · tối đa 50 MB</p>
            <input ref={input} type="file" accept=".csv,text/csv" className="sr-only" aria-label="Chọn tệp CSV" onChange={(e) => pick(e.target.files?.[0])} />
          </div>
          {upload.isPending && <Loading label="Đang tải tệp lên MinIO..." />}
          {upErr && <Alert tone="danger">{upErr.errors?.file?.[0] ?? upErr.message}</Alert>}
        </section>
        <section className="panel stack" aria-label="Tải từ Copernicus">
          <h3 style={{ fontSize: 16 }}>Tải từ Copernicus Marine <span className="mono text-muted" style={{ fontSize: 13 }}>F2.2</span></h3>
          <p className="text-small text-muted">Tải NetCDF GLORYS12V1 tầng mặt (thetao, so, uo, vo) theo khung vùng rồi chuyển sang CSV bằng script Python.</p>
          <div className="grid-2">
            <TextField label="Từ tháng" type="month" value={dl.from} onChange={(e) => setDl({ ...dl, from: e.target.value })} />
            <TextField label="Đến tháng" type="month" value={dl.to} onChange={(e) => setDl({ ...dl, to: e.target.value })} />
          </div>
          <div className="row"><Button variant="secondary" icon="download" loading={download.isPending} onClick={() => download.mutate()}>Tải dữ liệu</Button></div>
          {download.isError && <Alert tone="warning">{(download.error as Error).message}</Alert>}
        </section>
      </div>
      <h3 style={{ fontSize: 16 }}>Phiên bản dữ liệu <span className="mono text-muted" style={{ fontSize: 13 }}>F2.6</span></h3>
      <QueryState query={versions} loading={<SkeletonRows cols={6} />} isEmpty={(d) => !d.length} empty={<Empty title="Vùng chưa có dữ liệu" text="Nhập tệp CSV hoặc tải từ Copernicus để tạo phiên bản dữ liệu đầu tiên." />}>
        {(d) => (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Mã</th><th>Khoảng tháng</th><th>Tệp gốc</th><th className="num">Số dòng</th><th>Trạng thái</th><th>Nhập lúc</th><th className="actions"><span className="sr-only">Thao tác</span></th></tr></thead>
            <tbody>{d.map((x) => (
              <tr key={x.id}>
                <td>{x.code}</td><td>{fmtMonth(x.period_from)} - {fmtMonth(x.period_to)}</td><td className="mono text-small">{x.file_path}</td><td className="num">{fmtInt(x.row_count)}</td>
                <td>{x.status === 'importing' ? <Badge tone="warning">Đang nhập</Badge> : x.status === 'failed' ? <Badge tone="danger">Lỗi</Badge> : x.is_active ? <Badge tone="success">Đang dùng</Badge> : <Badge>Sẵn sàng</Badge>}</td>
                <td className="text-small">{fmtDateTime(x.created_at)}</td>
                <td className="actions">
                  {!x.is_active && x.status === 'ready' && <Button variant="secondary" compact onClick={() => activate.mutate(x.id)} loading={activate.isPending && activate.variables === x.id}>Kích hoạt</Button>}{' '}
                  <Button variant="ghost" compact iconOnly icon="trash" disabled={x.is_active} onClick={() => setDel(x)}>{`Xóa phiên bản ${x.code}`}</Button>
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </QueryState>
      <ConfirmDialog open={del != null} title={`Xóa phiên bản ${del?.code}?`} message="Xóa số đo của phiên bản này và tệp gốc trong MinIO. Không xóa được nếu đã có lần chạy dùng phiên bản này." confirmLabel="Xóa" danger loading={remove.isPending} onConfirm={() => remove.mutate(del!.id)} onClose={() => setDel(null)} />
    </div>
  );
}

/** S12 - F2.1 vùng nghiên cứu, F2.2 tải Copernicus, F2.3 nhập CSV, F2.4 tiền xử lý, F2.6 phiên bản dữ liệu. */
export default function RegionsPage() {
  const regions = useQuery({ queryKey: ['regions'], queryFn: dataApi.regions });
  const [sel, setSel] = useState<number | null>(null);
  const [form, setForm] = useState<{ region: Region | null } | null>(null);
  const region = regions.data?.find((r) => r.id === sel) ?? regions.data?.[0];
  return (
    <div className="page">
      <PageHeader overline="Quản trị" title="Vùng nghiên cứu và dữ liệu" code="F2.1-F2.6" description="Mỗi vùng có dữ liệu, mạng lưới, lần chạy và bản công bố riêng; thêm vùng không cần sửa mã."
        actions={<Button icon="plus" onClick={() => setForm({ region: null })}>Khai báo vùng</Button>} />
      <QueryState query={regions} loading={<SkeletonRows cols={5} />} isEmpty={(d) => !d.length} empty={<Empty title="Chưa có vùng nghiên cứu" action={<Button onClick={() => setForm({ region: null })}>Khai báo vùng đầu tiên</Button>} />}>
        {(d) => (
          <div className="stack">
            <div className="table-wrap"><table className="table">
              <thead><tr><th>Vùng</th><th>Khung tọa độ</th><th>Dữ liệu</th><th>Công bố</th><th>Tạo lúc</th><th className="actions"><span className="sr-only">Thao tác</span></th></tr></thead>
              <tbody>{d.map((r) => (
                <tr key={r.id} style={r.id === region?.id ? { background: 'var(--color-primary-subtle)' } : undefined}>
                  <td><button type="button" className="btn btn-ghost btn-compact" onClick={() => setSel(r.id)} aria-pressed={r.id === region?.id}>{r.name}</button></td>
                  <td className="num text-small">{fmt(r.lat_min, 2)}-{fmt(r.lat_max, 2)}°N · {fmt(r.lon_min, 2)}-{fmt(r.lon_max, 2)}°E</td>
                  <td>{r.has_data ? <Badge tone="success">Có dữ liệu</Badge> : <Badge>Chưa có</Badge>}</td>
                  <td>{r.has_published ? <Badge tone="info">Đã công bố</Badge> : <Badge>Chưa</Badge>}</td>
                  <td className="text-small">{fmtDateTime(r.created_at)}</td>
                  <td className="actions"><Button variant="ghost" compact iconOnly icon="edit" onClick={() => setForm({ region: r })}>{`Sửa vùng ${r.name}`}</Button></td>
                </tr>
              ))}</tbody>
            </table></div>
            {region && <><h3 style={{ marginTop: 8 }}>Dữ liệu vùng {region.name}</h3><Versions key={region.id} region={region} /></>}
          </div>
        )}
      </QueryState>
      {form && <RegionForm region={form.region} onClose={() => setForm(null)} />}
    </div>
  );
}
