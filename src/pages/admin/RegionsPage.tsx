import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { lazy, Suspense, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { SelectField, TextField } from '../../components/Field';
import { Icon } from '../../components/Icon';
import { ConfirmDialog, Modal } from '../../components/Modal';
import { PageHeader, Stat } from '../../components/Page';
import { Alert, Empty, Loading, QueryState, SkeletonRows } from '../../components/States';
import { useToast } from '../../components/Toast';
import { loadLand, MIN_SEA_SHARE, seaShare } from '../../features/map/land';
import { dataApi } from '../../services/api';
import { useRegion } from '../../store/RegionContext';
import { isAvailable } from '../../services/client';
import type { ApiError, CopernicusDownload, DatasetVersion, ImportPreview, Region } from '../../services/types';
import { fmt, fmtDateTime, fmtInt, fmtMonth, fmtMs } from '../../utils/format';

const BBoxPreview = lazy(() => import('../../features/map/BBoxPreview'));

function RegionForm({ region, onClose }: { region: Region | null; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [v, setV] = useState({ name: region?.name ?? '', lat_min: region?.lat_min ?? 10.5, lat_max: region?.lat_max ?? 13.5, lon_min: region?.lon_min ?? 108.8333, lon_max: region?.lon_max ?? 111.5 });
  const locked = Boolean(region?.has_data);
  const [sea, setSea] = useState<number | null>(null);
  const m = useMutation({
    mutationFn: () => { const b = { ...v, name: v.name.trim().replace(/\s+/g, ' ') }; return region ? dataApi.updateRegion(region.id, b) : dataApi.createRegion(b); },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ['regions'] }); qc.invalidateQueries({ queryKey: ['public', 'regions'] }); toast({ tone: 'success', title: region ? 'Đã lưu vùng' : 'Đã tạo vùng' }); onClose(); },
  });
  const [local, setLocal] = useState<Record<string, string>>({});
  const e = { ...((m.error as ApiError | null)?.errors ?? {}), ...Object.fromEntries(Object.entries(local).map(([k, x]) => [k, [x]])) };
  const num = (k: keyof typeof v) => (ev: { target: { value: string } }) => setV({ ...v, [k]: Number(ev.target.value) });
  const [checking, setChecking] = useState(false);
  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    const l: Record<string, string> = {};
    if (!v.name.trim()) l.name = 'Vui lòng nhập tên.';
    if (!(v.lat_min < v.lat_max)) l.lat_max = 'Vĩ độ max phải lớn hơn vĩ độ min.';
    if (!(v.lon_min < v.lon_max)) l.lon_max = 'Kinh độ max phải lớn hơn kinh độ min.';
    if (!locked && !l.lat_max && !l.lon_max) {
      // BUG-R3-A2-4: tính tỷ lệ biển lúc bấm lưu, chờ mặt nạ đất liền tải xong (không dựa vào số bản đồ đã kịp đo)
      setChecking(true);
      const box = { latMin: v.lat_min, latMax: v.lat_max, lonMin: v.lon_min, lonMax: v.lon_max };
      const share = await loadLand().then((mask) => seaShare(mask, box)).catch(() => sea).finally(() => setChecking(false));
      if (share != null && share < MIN_SEA_SHARE) l.bbox = `Khung chủ yếu là đất liền (biển chỉ ≈ ${Math.round(share * 100)}%). Kéo khung ra phía biển hoặc sửa tọa độ.`;
    }
    setLocal(l);
    if (!Object.keys(l).length) m.mutate();
  };
  return (
    <Modal open title={region ? `Sửa vùng ${region.name}` : 'Khai báo vùng nghiên cứu'} onClose={onClose} wide
      actions={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button type="submit" form="region-form" loading={m.isPending || checking}>{region ? 'Lưu' : 'Xác nhận và lưu'}</Button></>}>
      <form id="region-form" className="stack" onSubmit={submit} noValidate>
        {locked && <Alert tone="info">Vùng đã có dữ liệu: chỉ sửa được tên, không sửa tọa độ.</Alert>}
        {m.isError && !Object.keys(e).length && <Alert tone="danger">{(m.error as Error).message}</Alert>}
        <TextField label="Tên vùng" required value={v.name} onChange={(ev) => { setV({ ...v, name: ev.target.value }); setLocal(({ name: _n, ...r }) => r); }} error={e.name} maxLength={100} autoComplete="off" placeholder="Ví dụ Khánh Hòa" data-autofocus />
        <Suspense fallback={<Loading />}><BBoxPreview latMin={v.lat_min} latMax={v.lat_max} lonMin={v.lon_min} lonMax={v.lon_max}
          onSeaShare={setSea}
          onPick={locked ? undefined : (bb) => { setV((x) => ({ ...x, lat_min: bb.latMin, lat_max: bb.latMax, lon_min: bb.lonMin, lon_max: bb.lonMax })); setLocal(({ lat_max: _a, lon_max: _b, bbox: _c, ...r }) => r); }} /></Suspense>
        {e.bbox && <Alert tone="danger">{e.bbox[0]}</Alert>}
        <fieldset className="fieldset">
          <legend>Tọa độ khung vùng <span className="text-small text-muted">{locked ? '' : '(tự điền khi vẽ trên bản đồ; gõ để chỉnh chính xác)'}</span></legend>
          <div className="grid-4">
            <TextField label="Vĩ độ min (°N)" type="number" step="0.0001" value={v.lat_min} onChange={num('lat_min')} disabled={locked} />
            <TextField label="Vĩ độ max (°N)" type="number" step="0.0001" value={v.lat_max} onChange={num('lat_max')} disabled={locked} error={e.lat_max} />
            <TextField label="Kinh độ min (°E)" type="number" step="0.0001" value={v.lon_min} onChange={num('lon_min')} disabled={locked} />
            <TextField label="Kinh độ max (°E)" type="number" step="0.0001" value={v.lon_max} onChange={num('lon_max')} disabled={locked} error={e.lon_max} />
          </div>
        </fieldset>
        <p className="text-small text-muted">Ô đất liền trong khung tự bị loại khi nhập dữ liệu (không có nhiệt độ, độ mặn). Mô tả vùng chưa lưu được ở v1 (giữ đúng ERD).</p>
      </form>
    </Modal>
  );
}

const CAN_DELETE_REGION = isAvailable('DELETE', '/regions/0');

/** N11 xóa mềm vùng: gõ lại đúng tên vùng để xác nhận (vùng có thể chứa nhiều năm dữ liệu và bản công bố). */
function RegionDeleteDialog({ region, onClose }: { region: Region; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [name, setName] = useState('');
  const m = useMutation({
    mutationFn: () => dataApi.deleteRegion(region.id, name.trim()),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['regions'] }); qc.invalidateQueries({ queryKey: ['public', 'regions'] });
      toast({ tone: 'success', title: `Đã xóa vùng ${region.name}`, text: 'Xem hoặc khôi phục ở bộ lọc Đã xóa.' }); onClose();
    },
  });
  const err = m.error as ApiError | null;
  const ok = name.trim() === region.name;
  return (
    <Modal open title={`Xóa vùng ${region.name}?`} onClose={onClose}
      actions={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button variant="danger" type="submit" form="region-delete" disabled={!ok} loading={m.isPending}>Xóa vùng</Button></>}>
      <form id="region-delete" className="stack" onSubmit={(e) => { e.preventDefault(); if (ok) m.mutate(); }} noValidate>
        <p className="text-muted text-long">
          Vùng bị ẩn khỏi danh sách vùng, bản đồ công khai, trang so sánh và danh sách lần chạy, lô
          {region.has_published ? '; người xem không còn thấy bản công bố của vùng' : ''}. Dữ liệu, mạng lưới và lần chạy vẫn giữ nguyên,
          khôi phục được ở bộ lọc <b>Đã xóa</b>. Vùng đang tải, nhập, dựng mạng hoặc chạy phân cụm thì chưa xóa được.
        </p>
        {err && !err.errors && <Alert tone="danger">{err.message}</Alert>}
        <TextField label={`Gõ "${region.name}" để xác nhận`} value={name} onChange={(e) => setName(e.target.value)} error={err?.errors?.name} autoComplete="off" data-autofocus />
      </form>
    </Modal>
  );
}

function DeletedRegions() {
  const qc = useQueryClient();
  const toast = useToast();
  const deleted = useQuery({ queryKey: ['regions', 'deleted'], queryFn: dataApi.deletedRegions });
  const restore = useMutation({
    mutationFn: (r: Region) => dataApi.restoreRegion(r.id),
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ['regions'] }); qc.invalidateQueries({ queryKey: ['public', 'regions'] }); toast({ tone: 'success', title: `Đã khôi phục vùng ${r.name}` }); },
    onError: (e) => toast({ tone: 'error', title: 'Không khôi phục được vùng', text: (e as Error).message }),
  });
  return (
    <QueryState query={deleted} loading={<SkeletonRows cols={5} />} isEmpty={(d) => !d.length} empty={<Empty title="Chưa xóa vùng nào" />}>
      {(d) => (
        <div className="table-wrap"><table className="table">
          <thead><tr><th>Vùng</th><th>Khung tọa độ</th><th>Dữ liệu</th><th>Công bố</th><th>Xóa lúc</th><th className="actions"><span className="sr-only">Thao tác</span></th></tr></thead>
          <tbody>{d.map((r) => (
            <tr key={r.id}>
              <td>{r.name}</td>
              <td className="num text-small">{fmt(r.lat_min, 2)}-{fmt(r.lat_max, 2)}°N · {fmt(r.lon_min, 2)}-{fmt(r.lon_max, 2)}°E</td>
              <td>{r.has_data ? <Badge tone="success">Có dữ liệu</Badge> : <Badge>Chưa có</Badge>}</td>
              <td>{r.has_published ? <Badge tone="info">Đã công bố</Badge> : <Badge>Chưa</Badge>}</td>
              <td className="text-small">{fmtDateTime(r.deleted_at ?? r.created_at)}</td>
              <td className="actions"><Button variant="secondary" compact icon="refresh" loading={restore.isPending && restore.variables?.id === r.id} onClick={() => restore.mutate(r)}>Khôi phục</Button></td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </QueryState>
  );
}

const REASON: Record<string, string> = { format: 'sai định dạng', nan: 'ô đất liền / thiếu giá trị', outside: 'ngoài khung vùng', duplicate: 'trùng ô và tháng' };
const CAN_DOWNLOAD = isAvailable('POST', '/regions/0/downloads');
const DL_ACTIVE: CopernicusDownload['status'][] = ['queued', 'downloading', 'converting'];
const DL_HINT: Record<string, string> = {
  credentials: 'Kiểm tra lại COPERNICUSMARINE_SERVICE_USERNAME/PASSWORD trong .env của máy chủ.',
  network: 'Thử lại sau ít phút.',
  request: 'Kiểm tra khoảng tháng (GLORYS12V1 theo tháng có dữ liệu từ 01/1993) và khung tọa độ của vùng.',
};

/** Trạng thái lần tải Copernicus gần nhất (F2.2): hàng đợi → tải → chuyển CSV → xem trước. */
function DownloadStatus({ d, onOpen }: { d: CopernicusDownload; onOpen: () => void }) {
  const range = `${fmtMonth(d.month_from)} - ${fmtMonth(d.month_to)}`;
  if (d.status === 'queued') return <Loading label={`Đang chờ trong hàng đợi để tải ${range}...`} />;
  if (d.status === 'downloading') return <Loading label={`Đang tải ${range} từ Copernicus Marine...`} />;
  if (d.status === 'converting') return <Loading label="Đang chuyển NetCDF sang CSV và kiểm tra từng dòng..." />;
  if (d.status === 'failed') return <Alert tone="danger">Lần tải {range} thất bại: {d.error} {d.error_code ? DL_HINT[d.error_code] ?? '' : ''}</Alert>;
  return (
    <Alert tone="success">
      Đã tải {range}{d.bytes ? ` (${fmt(d.bytes / 1048576, 1)} MB)` : ''} lúc {fmtDateTime(d.finished_at!)}: {fmtInt(d.preview?.valid_rows ?? 0)} dòng hợp lệ.{' '}
      <Button variant="secondary" compact onClick={onOpen}>Xem và xác nhận nhập</Button>
    </Alert>
  );
}

/** Hộp xác nhận nhập sau khi kiểm tra tệp (F2.3, F2.4). */
function PreviewDialog({ p, code, onCode, onClose, onConfirm, loading, error }: {
  p: ImportPreview; code: string; onCode: (v: string) => void; onClose: () => void;
  onConfirm: (mode: 'skip' | 'overwrite') => void; loading: boolean; error: ApiError | null;
}) {
  const [mode, setMode] = useState<'skip' | 'overwrite'>('skip');
  const reasons = Object.entries(p.skipped_by_reason ?? {}).filter(([, n]) => n);
  return (
    <Modal open wide title={`Kiểm tra tệp ${p.file_name}`} onClose={onClose}
      actions={<><Button variant="secondary" onClick={onClose}>Hủy</Button><Button onClick={() => onConfirm(mode)} loading={loading} disabled={!p.valid_rows} data-autofocus>Xác nhận nhập</Button></>}>
      <div className="stack">
        {error && <Alert tone="danger">{error.errors?.upload_id?.[0] ?? error.message}</Alert>}
        {p.source && (
          <Alert tone="info">
            {p.source.origin === 'copernicus' ? <>Đã tải từ Copernicus Marine ({p.source.dataset}) và chuyển</> : 'Đã chuyển'} từ NetCDF <b>{p.source.file_name}</b> sang CSV: {fmtInt(p.source.months)} tháng, {fmtInt(p.source.cells)} ô biển
            {p.source.depth != null ? `, tầng sâu ${fmt(p.source.depth, 2)} m` : ''}; bỏ {fmtInt(p.source.dropped)} ô-tháng đất liền (thiếu nhiệt độ hoặc độ mặn)
            {p.source.outside ? `, ${fmtInt(p.source.outside)} ô-tháng nằm ngoài lưới của vùng` : ''}. Tệp .nc gốc lưu cùng CSV trên MinIO.
          </Alert>
        )}
        <div className="grid-4">
          <Stat label="Tổng số dòng" value={fmtInt(p.total_rows)} />
          <Stat label="Dòng hợp lệ" value={fmtInt(p.valid_rows)} />
          <Stat label="Số ô biển" value={fmtInt(p.cells)} />
          <Stat label="Khoảng tháng" value={p.period_from ? `${fmtMonth(p.period_from)} - ${fmtMonth(p.period_to!)}` : '-'} hint={`${fmtInt(p.months)} tháng`} />
        </div>
        {reasons.length > 0
          ? <Alert tone="info">Bỏ qua {fmtInt(p.skipped_rows)} dòng: {reasons.map(([k, n]) => `${fmtInt(n)} ${REASON[k] ?? k}`).join(', ')}.</Alert>
          : <Alert tone="success">Không có dòng nào bị bỏ qua.</Alert>}
        {(p.warnings ?? []).map((w) => <Alert key={w} tone="warning">{w}</Alert>)}
        {p.existing_version && (
          <fieldset className="fieldset">
            <legend>Tệp này đã nhập ở phiên bản {p.existing_version.code} ({fmtInt(p.existing_version.row_count)} dòng)</legend>
            <label className="row"><input type="radio" name="dup" checked={mode === 'skip'} onChange={() => setMode('skip')} /> Bỏ qua dòng đã có (không sinh dòng trùng)</label>
            <label className="row"><input type="radio" name="dup" checked={mode === 'overwrite'} onChange={() => setMode('overwrite')} /> Ghi đè giá trị đã có</label>
          </fieldset>
        )}
        {!p.existing_version && <TextField label="Mã phiên bản (tùy chọn)" value={code} onChange={(e) => onCode(e.target.value)} maxLength={20} autoComplete="off" spellCheck={false} placeholder="Ví dụ GLORYS12V1-2020-2024" hint="Tối đa 20 ký tự; để trống thì hệ thống tự đặt." error={error?.errors?.code} />}
        <details>
          <summary className="text-small">20 dòng đầu và kết quả kiểm tra</summary>
          <div className="table-wrap" style={{ maxHeight: 260, overflow: 'auto' }}><table className="table">
            <thead><tr><th className="num">Dòng</th><th>Kết quả</th></tr></thead>
            <tbody>{p.rows.map((r) => <tr key={r.line}><td className="num">{r.line}</td><td>{r.status === 'ok' ? 'Hợp lệ' : r.status}</td></tr>)}</tbody>
          </table></div>
        </details>
        <p className="text-small text-muted">Tệp gốc đã lưu ở MinIO ({p.upload_id.slice(0, 12)}…). Nhập chạy trong hàng đợi; danh sách phiên bản tự cập nhật.</p>
      </div>
    </Modal>
  );
}

function ImportSummary({ v }: { v: DatasetVersion }) {
  const r = v.import;
  if (!r) return null;
  if (v.status === 'importing') return <span className="text-small text-muted">Đã đọc {fmtInt(r.processed_rows ?? 0)} dòng…</span>;
  if (v.status === 'failed') return <span className="text-small" style={{ color: 'var(--color-danger-text)' }}>{r.message ?? 'Nhập lỗi.'}</span>;
  if (r.inserted_rows == null) return null;
  return (
    <span className="text-small text-muted">
      Mới {fmtInt(r.inserted_rows)} · cập nhật {fmtInt(r.updated_rows)} · giữ nguyên {fmtInt(r.unchanged_rows)}
      {r.skipped_rows ? ` · bỏ qua ${fmtInt(r.skipped_rows)}` : ''} · {fmtMs(r.duration_ms)}
      {r.auto_network_id ? ` · tự dựng mạng lưới #${r.auto_network_id} (8 hướng, h=1)` : ''}
    </span>
  );
}

function Versions({ region }: { region: Region }) {
  const qc = useQueryClient();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [code, setCode] = useState('');
  const [del, setDel] = useState<DatasetVersion | null>(null);
  // F2.6: phiên bản có lần chạy phụ thuộc → máy chủ trả 409 kèm dependent_runs, hỏi xác nhận lần hai.
  const [depends, setDepends] = useState<{ v: DatasetVersion; message: string } | null>(null);
  const [dl, setDl] = useState({ from: '2020-01', to: '2024-12' });
  const versions = useQuery({ queryKey: ['versions', region.id], queryFn: () => dataApi.versions(region.id), refetchInterval: (q) => (q.state.data?.some((x) => x.status === 'importing') ? 1000 : false) });
  const inv = () => { qc.invalidateQueries({ queryKey: ['versions'] }); qc.invalidateQueries({ queryKey: ['regions'] }); qc.invalidateQueries({ queryKey: ['public'] }); };
  const preview = useMutation({ mutationFn: (f: File) => dataApi.preview(region.id, f) });
  const [dlShown, setDlShown] = useState<ImportPreview | null>(null);
  const downloads = useQuery({ queryKey: ['downloads', region.id], queryFn: () => dataApi.downloads(region.id), enabled: CAN_DOWNLOAD,
    refetchInterval: (q) => (q.state.data?.items.some((x) => DL_ACTIVE.includes(x.status)) ? 2000 : false) });
  const confirm = useMutation({
    mutationFn: (mode: 'skip' | 'overwrite') => dataApi.importVersion(region.id, { upload_id: (preview.data ?? dlShown)!.upload_id, code: code.trim() || undefined, on_duplicate: mode }),
    onSuccess: (v) => { preview.reset(); setDlShown(null); setCode(''); inv(); toast({ tone: 'info', title: `Đang nhập phiên bản ${v.code}`, text: 'Hệ thống ghi ô lưới và số đo vào CSDL trong hàng đợi.' }); },
  });
  const activate = useMutation({ mutationFn: dataApi.activateVersion, onSuccess: () => { inv(); toast({ tone: 'success', title: 'Đã kích hoạt phiên bản dữ liệu' }); }, onError: (e) => toast({ tone: 'error', title: 'Không kích hoạt được', text: (e as Error).message }) });
  const remove = useMutation({
    mutationFn: ({ v, confirm }: { v: DatasetVersion; confirm?: boolean }) => dataApi.deleteVersion(v.id, confirm),
    onSuccess: (r) => {
      inv(); setDel(null); setDepends(null);
      const runs = r.deleted_runs ? ` và ${fmtInt(r.deleted_runs)} lần chạy` : '';
      toast({ tone: 'success', title: 'Đã xóa phiên bản', text: r.deleted_observations != null ? `Đã xóa ${fmtInt(r.deleted_observations)} dòng số đo${runs}.` : undefined });
    },
    onError: (e, { v, confirm }) => {
      const err = e as ApiError;
      setDel(null);
      if (err.status === 409 && err.data?.dependent_runs && !confirm) { setDepends({ v, message: err.message }); return; }
      setDepends(null);
      toast({ tone: 'error', title: 'Không xóa được', text: err.message });
    },
  });
  const download = useMutation({ mutationFn: () => dataApi.download(region.id, { month_from: dl.from, month_to: dl.to }), onSuccess: () => qc.invalidateQueries({ queryKey: ['downloads', region.id] }) });
  const latest = downloads.data?.items[0];
  const canDl = CAN_DOWNLOAD && downloads.data?.configured === true;
  const dlBusy = latest != null && DL_ACTIVE.includes(latest.status);
  const dlErr = download.error as ApiError | null;
  const shown = preview.data ?? dlShown;
  const pick = (f: File | undefined) => { if (f) { confirm.reset(); preview.mutate(f); } if (input.current) input.current.value = ''; };
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files[0]); };
  const upErr = preview.error as ApiError | null;
  return (
    <div className="stack">
      <div className="grid-2" style={{ alignItems: 'start' }}>
        <section className="panel stack" aria-label="Nhập dữ liệu CSV">
          <h3 style={{ fontSize: 16 }}>Nhập CSV hoặc NetCDF <span className="mono text-muted" style={{ fontSize: 13 }}>F2.2 · F2.3 · F2.4</span></h3>
          <div className={`dropzone${over ? ' is-over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop} onClick={() => input.current?.click()}>
            <Icon name="upload" size={24} />
            <p style={{ marginTop: 8 }}><b>Kéo thả tệp CSV hoặc NetCDF (.nc) vào đây</b> hoặc <button type="button" className="btn btn-ghost btn-compact" onClick={(e) => { e.stopPropagation(); input.current?.click(); }}>chọn tệp</button></p>
            <p className="text-small text-muted">CSV: cột time, row, col, latitude, longitude, thetao, so, uo, vo · NetCDF: GLORYS12V1 theo tháng, biến thetao, so, uo, vo (tự chuyển sang CSV) · tối đa 50 MB</p>
            <input ref={input} type="file" accept=".csv,.nc,text/csv" className="sr-only" aria-label="Chọn tệp CSV hoặc NetCDF" onChange={(e) => pick(e.target.files?.[0])} />
          </div>
          {preview.isPending && <Loading label={preview.variables?.name.toLowerCase().endsWith('.nc') ? 'Đang chuyển NetCDF sang CSV và kiểm tra từng dòng...' : 'Đang tải tệp lên MinIO và kiểm tra từng dòng...'} />}
          {upErr && <Alert tone="danger">{upErr.errors?.file?.[0] ?? upErr.message}</Alert>}
        </section>
        <section className="panel stack" aria-label="Tải từ Copernicus">
          <h3 style={{ fontSize: 16 }}>Tải từ Copernicus Marine <span className="mono text-muted" style={{ fontSize: 13 }}>F2.2</span>{!CAN_DOWNLOAD && <> <Badge>Cần tài khoản</Badge></>}{CAN_DOWNLOAD && downloads.data && !downloads.data.configured && <> <Badge tone="warning">Chưa cấu hình</Badge></>}</h3>
          <p className="text-small text-muted">Tải NetCDF GLORYS12V1 tầng mặt (thetao, so, uo, vo) theo khung tọa độ của vùng, chuyển sang CSV rồi kiểm tra như khi nhập tệp. Chạy trong hàng đợi; xong thì xem trước và xác nhận nhập.</p>
          {!CAN_DOWNLOAD && <Alert tone="info">Tải trực tiếp cần tài khoản Copernicus Marine (chưa có). Tải tệp .nc ở trang Copernicus Marine (bộ dữ liệu cmems_mod_glo_phy_my_0.083deg_P1M-m, tầng mặt, biến thetao, so, uo, vo) rồi thả vào khung bên trái: hệ thống tự chuyển sang CSV.</Alert>}
          {CAN_DOWNLOAD && downloads.data && !downloads.data.configured && <Alert tone="info">Máy chủ chưa cấu hình tài khoản Copernicus Marine (COPERNICUSMARINE_SERVICE_USERNAME/PASSWORD). Trong lúc chờ, tải tệp .nc ở trang Copernicus Marine rồi thả vào khung bên trái.</Alert>}
          <div className="grid-2">
            <TextField label="Từ tháng" type="month" value={dl.from} min={downloads.data?.first_month} onChange={(e) => setDl({ ...dl, from: e.target.value })} disabled={!canDl} />
            <TextField label="Đến tháng" type="month" value={dl.to} min={downloads.data?.first_month} onChange={(e) => setDl({ ...dl, to: e.target.value })} disabled={!canDl} />
          </div>
          <div className="row"><Button variant="secondary" icon="download" loading={download.isPending} disabled={!canDl || dlBusy || !dl.from || !dl.to} onClick={() => download.mutate()}>Tải dữ liệu</Button>
            {downloads.data && <span className="text-small text-muted">Mỗi lần tối đa {downloads.data.max_months} tháng · <span className="mono">{downloads.data.dataset}</span></span>}</div>
          {dlErr && <Alert tone="danger">{dlErr.errors?.month_from?.[0] ?? dlErr.errors?.month_to?.[0] ?? dlErr.message}</Alert>}
          {latest && <DownloadStatus d={latest} onOpen={() => { confirm.reset(); setDlShown(latest.preview); }} />}
        </section>
      </div>
      <h3 style={{ fontSize: 16 }}>Phiên bản dữ liệu <span className="mono text-muted" style={{ fontSize: 13 }}>F2.6</span></h3>
      <QueryState query={versions} loading={<SkeletonRows cols={6} />} isEmpty={(d) => !d.length} empty={<Empty title="Vùng chưa có dữ liệu" text="Nhập tệp CSV để tạo phiên bản dữ liệu đầu tiên. Phiên bản đầu tiên tự được kích hoạt." />}>
        {(d) => (
          <div className="table-wrap"><table className="table">
            <thead><tr><th>Mã</th><th>Khoảng tháng</th><th>Tệp gốc (MinIO)</th><th className="num">Số dòng</th><th>Trạng thái</th><th>Nhập lúc</th><th className="actions"><span className="sr-only">Thao tác</span></th></tr></thead>
            <tbody>{d.map((x) => (
              <tr key={x.id}>
                <td>{x.code}<br /><ImportSummary v={x} /></td><td>{fmtMonth(x.period_from)} - {fmtMonth(x.period_to)}</td><td className="mono text-small" style={{ maxWidth: 220, overflowWrap: 'anywhere' }}>{x.file_path}</td><td className="num">{fmtInt(x.row_count)}</td>
                <td>{x.status === 'importing' ? <Badge tone="warning">Đang nhập</Badge> : x.status === 'failed' ? <Badge tone="danger">Lỗi</Badge> : x.is_active ? <Badge tone="success">Đang dùng</Badge> : <Badge>Lưu trữ</Badge>}</td>
                <td className="text-small">{fmtDateTime(x.created_at)}</td>
                <td className="actions">
                  {!x.is_active && x.status === 'ready' && <Button variant="secondary" compact onClick={() => activate.mutate(x.id)} loading={activate.isPending && activate.variables === x.id}>Kích hoạt</Button>}{' '}
                  <Button variant="ghost" compact iconOnly icon="trash" disabled={x.is_active || x.status === 'importing'} onClick={() => setDel(x)}>{`Xóa phiên bản ${x.code}`}</Button>
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </QueryState>
      {shown && <PreviewDialog p={shown} code={code} onCode={setCode} onClose={() => { preview.reset(); setDlShown(null); }} onConfirm={(m) => confirm.mutate(m)} loading={confirm.isPending} error={confirm.error as ApiError | null} />}
      <ConfirmDialog open={del != null} title={`Xóa phiên bản ${del?.code}?`} message="Xóa số đo của phiên bản này và tệp gốc trong MinIO (nếu không phiên bản nào khác dùng). Không xóa được phiên bản đang dùng." confirmLabel="Xóa" danger loading={remove.isPending} onConfirm={() => remove.mutate({ v: del! })} onClose={() => setDel(null)} />
      <ConfirmDialog open={depends != null} title={`Xóa cả lần chạy của phiên bản ${depends?.v.code}?`} message={`${depends?.message ?? ''} Nhãn cụm và chỉ số của các lần chạy này cũng bị xóa, không hoàn tác được.`} confirmLabel="Xóa phiên bản và lần chạy" danger loading={remove.isPending} onConfirm={() => remove.mutate({ v: depends!.v, confirm: true })} onClose={() => setDepends(null)} />
    </div>
  );
}

/** S12 - F2.1 vùng nghiên cứu, F2.2 tải Copernicus, F2.3 nhập CSV, F2.4 tiền xử lý, F2.6 phiên bản dữ liệu. */
export default function RegionsPage() {
  const regions = useQuery({ queryKey: ['regions'], queryFn: dataApi.regions });
  // KT-TH-06: vùng đang chọn là "Vùng làm việc" chung (lưu localStorage), giữ sau khi tải lại và đồng bộ với các trang khác.
  const { regionId: sel, setRegionId: setSel } = useRegion();
  const [form, setForm] = useState<{ region: Region | null } | null>(null);
  const [view, setView] = useState<'active' | 'deleted'>('active');
  const [del, setDel] = useState<Region | null>(null);
  const region = regions.data?.find((r) => r.id === sel) ?? regions.data?.[0];
  return (
    <div className="page">
      <PageHeader overline="Quản trị" title="Vùng nghiên cứu và dữ liệu" code="F2.1-F2.6" description="Mỗi vùng có dữ liệu, mạng lưới, lần chạy và bản công bố riêng; thêm vùng không cần sửa mã."
        actions={<Button icon="plus" onClick={() => setForm({ region: null })}>Khai báo vùng</Button>} />
      {CAN_DELETE_REGION && (
        <div className="section-band row" style={{ marginBottom: 16 }}>
          <SelectField label="Hiển thị" value={view} onChange={(e) => setView(e.target.value as 'active' | 'deleted')}>
            <option value="active">Vùng đang dùng</option><option value="deleted">Đã xóa</option>
          </SelectField>
        </div>
      )}
      {view === 'deleted' ? <DeletedRegions /> : <QueryState query={regions} loading={<SkeletonRows cols={5} />} isEmpty={(d) => !d.length} empty={<Empty title="Chưa có vùng nghiên cứu" action={<Button onClick={() => setForm({ region: null })}>Khai báo vùng đầu tiên</Button>} />}>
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
                  <td className="actions">
                    <Button variant="ghost" compact iconOnly icon="edit" onClick={() => setForm({ region: r })}>{`Sửa vùng ${r.name}`}</Button>
                    {CAN_DELETE_REGION && <Button variant="ghost" compact iconOnly icon="trash" onClick={() => setDel(r)}>{`Xóa vùng ${r.name}`}</Button>}
                  </td>
                </tr>
              ))}</tbody>
            </table></div>
            {region && <><h3 style={{ marginTop: 8 }}>Dữ liệu vùng {region.name}</h3><Versions key={region.id} region={region} /></>}
          </div>
        )}
      </QueryState>}
      {form && <RegionForm region={form.region} onClose={() => setForm(null)} />}
      {del && <RegionDeleteDialog region={del} onClose={() => setDel(null)} />}
    </div>
  );
}
