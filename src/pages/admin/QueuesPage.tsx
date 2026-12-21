import { useQuery } from '@tanstack/react-query';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { PageHeader } from '../../components/Page';
import { Alert, Empty, QueryState, SkeletonRows } from '../../components/States';
import { adminApi } from '../../services/api';
import type { QueueStat } from '../../services/types';
import { fmtDateTime, fmtInt } from '../../utils/format';

const QUEUE_LABEL: Record<string, string> = {
  default: 'Lần chạy lẻ (F4.3-F4.5)',
  batch: 'Chạy hàng loạt (F4.6)',
  maintenance: 'Nhập dữ liệu, dựng mạng lưới',
};
/** Job chờ quá 5 phút mà chưa được lấy: có thể worker đang bận lô dài hoặc đã dừng. */
const SLOW_S = 300;

function fmtWait(s: number | null | undefined): string {
  if (s == null) return '-';
  if (s < 60) return `${s} giây`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} phút ${s % 60 ? `${s % 60} giây` : ''}`.trim();
  return `${Math.floor(m / 60)} giờ ${m % 60} phút`;
}

function QueueRow({ q }: { q: QueueStat }) {
  const slow = (q.oldest_wait_s ?? 0) > SLOW_S;
  return (
    <tr>
      <th scope="row"><div>{QUEUE_LABEL[q.name] ?? q.name}</div><div className="mono text-small text-muted">{q.name}</div></th>
      <td className="num">{fmtInt(q.pending)}</td>
      <td className="num">{fmtInt(q.reserved)}</td>
      <td className="num">{fmtInt(q.delayed)}</td>
      <td>{fmtWait(q.oldest_wait_s)} {slow && <Badge tone="warning">Chờ lâu</Badge>}</td>
      <td className="num">{q.recent.count ? `${fmtWait(Math.round(q.recent.avg_wait_s ?? 0))} / ${fmtWait(q.recent.p95_wait_s)}` : '-'}</td>
      <td className="text-small">{fmtDateTime(q.recent.last_started_at)}</td>
    </tr>
  );
}

/** N6 - theo dõi hàng đợi: số job đang chờ, đang chạy, thời gian chờ và job lỗi. Tự làm mới mỗi 10 giây. */
export default function QueuesPage() {
  const q = useQuery({ queryKey: ['queues'], queryFn: adminApi.queues, refetchInterval: 10_000 });
  const slow = q.data?.queues.filter((x) => (x.oldest_wait_s ?? 0) > SLOW_S) ?? [];
  return (
    <div className="page">
      <PageHeader overline="Quản trị" title="Theo dõi hàng đợi" code="N6"
        description="Các job chạy thuật toán, chạy lô, nhập dữ liệu nằm trong hàng đợi Redis và do worker xử lý. Trang tự làm mới mỗi 10 giây."
        actions={<Button variant="ghost" icon="refresh" onClick={() => q.refetch()} loading={q.isFetching}>Làm mới</Button>} />
      <QueryState query={q} loading={<SkeletonRows cols={7} rows={3} />}>
        {(d) => (
          <>
            {slow.length > 0 && (
              <Alert tone="warning" announce>
                Hàng {slow.map((x) => QUEUE_LABEL[x.name] ?? x.name).join(', ')} có job chờ quá {SLOW_S / 60} phút. Kiểm tra worker còn chạy không (<span className="mono">docker compose ps</span>) hoặc đang bận lô dài.
              </Alert>
            )}
            <div className="table-wrap" style={{ marginTop: 8 }}><table className="table">
              <caption className="sr-only">Trạng thái từng hàng đợi</caption>
              <thead><tr><th>Hàng đợi</th><th className="num">Đang chờ</th><th className="num">Đang chạy</th><th className="num">Hẹn giờ</th><th>Chờ lâu nhất</th><th className="num">Chờ TB / p95</th><th>Bắt đầu gần nhất</th></tr></thead>
              <tbody>{d.queues.map((x) => <QueueRow key={x.name} q={x} />)}</tbody>
            </table></div>
            <p className="text-small text-muted" style={{ margin: '4px 0 24px' }}>Đang chạy: job worker đã lấy ra. Hẹn giờ: job chờ tới giờ chạy. Chờ TB / p95 tính trên 200 job gần nhất của mỗi hàng. Cập nhật lúc {fmtDateTime(d.checked_at)}.</p>

            <h2 style={{ fontSize: 18 }}>Job lỗi <span className="text-muted">({fmtInt(d.failed.total)})</span></h2>
            {d.failed.total === 0 ? <Empty title="Không có job lỗi" text="Job chạy lỗi (hết thời gian, Python lỗi, mất kết nối) sẽ hiện ở đây cùng thông báo lỗi." /> : (
              <>
                <p className="text-small text-muted">Theo hàng: {Object.entries(d.failed.by_queue).map(([k, n]) => `${QUEUE_LABEL[k] ?? k}: ${fmtInt(n)}`).join(' · ')}. Hiện 20 job lỗi gần nhất. Job lỗi không tự chạy lại: làm lại việc đó ở trang tương ứng (Vùng, Mạng lưới, Chạy thuật toán, Lô).</p>
                <div className="table-wrap"><table className="table">
                  <thead><tr><th>Thời điểm</th><th>Việc bị lỗi</th><th>Nguyên nhân và cách xử lý</th></tr></thead>
                  <tbody>{d.failed.latest.map((f) => (
                    <tr key={f.id}>
                      <td className="text-small num" style={{ whiteSpace: 'nowrap' }}>{fmtDateTime(f.failed_at)}</td>
                      <td>
                        <div>{f.job_label ?? f.job?.split('\\').pop() ?? '-'}</div>
                        {f.target && <div className="text-small text-muted">{f.target}</div>}
                        <div className="text-small text-muted">Hàng: {QUEUE_LABEL[f.queue] ?? f.queue}</div>
                      </td>
                      <td className="text-small" style={{ wordBreak: 'break-word' }}>
                        <div><b>{f.reason ?? 'Lỗi khi chạy job.'}</b></div>
                        {f.hint && <div className="text-muted">{f.hint}</div>}
                        <details style={{ marginTop: 4 }}>
                          <summary className="text-muted" style={{ cursor: 'pointer' }}>Chi tiết kỹ thuật</summary>
                          <div className="mono" style={{ fontSize: 12, marginTop: 4 }}>{f.error}</div>
                        </details>
                      </td>
                    </tr>
                  ))}</tbody>
                </table></div>
              </>
            )}
          </>
        )}
      </QueryState>
    </div>
  );
}
