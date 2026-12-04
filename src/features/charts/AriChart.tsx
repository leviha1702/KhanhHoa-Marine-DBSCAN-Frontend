import { Line } from 'react-chartjs-2';
import { fmtMonth } from '../../utils/format';
import { baseOptions } from './setup';

/** F5.4 ARI giữa hai tháng liên tiếp; điểm dưới ngưỡng tô cam. */
export default function AriChart({ rows, threshold, color }: { rows: { month: string; ari: number | null }[]; threshold: number; color: string }) {
  const data = {
    labels: rows.map((r) => fmtMonth(r.month)),
    datasets: [
      { label: 'ARI với tháng trước', data: rows.map((r) => r.ari), borderColor: color, backgroundColor: rows.map((r) => (r.ari != null && r.ari < threshold ? '#F89406' : color)), pointRadius: rows.map((r) => (r.ari != null && r.ari < threshold ? 5 : 2)), borderWidth: 2, spanGaps: true },
      { label: `Ngưỡng ${threshold}`, data: rows.map(() => threshold), borderColor: '#F89406', borderDash: [6, 4], pointRadius: 0, borderWidth: 1.5 },
    ],
  };
  const o = baseOptions('ARI (1 = giống hệt)');
  return <Line data={data as never} options={{ ...o, scales: { ...o.scales, y: { ...o.scales!.y, min: -0.1, max: 1 } } } as never} aria-label="Biểu đồ ARI theo tháng" role="img" />;
}
