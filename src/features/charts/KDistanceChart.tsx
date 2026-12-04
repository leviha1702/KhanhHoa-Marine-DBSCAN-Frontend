import { Line } from 'react-chartjs-2';
import { baseOptions } from './setup';

/** F4.2 đồ thị k-distance; đường ngang đánh dấu ε gợi ý. */
export default function KDistanceChart({ distances, eps, k }: { distances: number[]; eps: number; k: number }) {
  const data = {
    labels: distances.map((_, i) => i),
    datasets: [
      { label: `Khoảng cách tới láng giềng thứ ${k} (đã sắp xếp)`, data: distances, borderColor: '#0E7490', backgroundColor: '#0E7490', pointRadius: 0, borderWidth: 2 },
      { label: `ε gợi ý = ${eps}`, data: distances.map(() => eps), borderColor: '#F89406', borderDash: [6, 4], pointRadius: 0, borderWidth: 1.5 },
    ],
  };
  const o = baseOptions('Khoảng cách (z-score)', 'Điểm (sắp xếp tăng dần)');
  return <Line data={data as never} options={{ ...o, scales: { ...o.scales, x: { ...o.scales!.x, ticks: { maxTicksLimit: 6 } } } } as never} aria-label="Đồ thị k-distance" role="img" />;
}
