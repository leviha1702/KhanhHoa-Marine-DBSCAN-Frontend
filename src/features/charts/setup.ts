import {
  BarElement, CategoryScale, Chart, Filler, Legend, LinearScale, LineElement, PointElement, ScatterController, Tooltip,
  type ChartOptions,
} from 'chart.js';
import { CLUSTER_COLORS } from '../map/colors';

Chart.register(CategoryScale, LinearScale, BarElement, LineElement, PointElement, ScatterController, Tooltip, Legend, Filler);
Chart.defaults.font.family = '"Be Vietnam Pro", Lato, "Segoe UI", Arial, sans-serif';
Chart.defaults.font.size = 12;
Chart.defaults.color = '#5D6885';
Chart.defaults.borderColor = '#E9EBF0';
Chart.defaults.animation = false;

/** Màu cố định cho 3 phương pháp, dùng chung bảng, biểu đồ, bản đồ song song. */
export const METHOD_COLOR = { baseline: CLUSTER_COLORS[0], spatial: CLUSTER_COLORS[1], network: CLUSTER_COLORS[2], network_adaptive: CLUSTER_COLORS[4] } as const;

export const baseOptions = (yTitle?: string, xTitle?: string): ChartOptions<'line' | 'bar' | 'scatter'> => ({
  responsive: true,
  maintainAspectRatio: false,
  interaction: { mode: 'nearest', intersect: false },
  plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, boxHeight: 12 } } },
  scales: {
    x: { title: { display: Boolean(xTitle), text: xTitle }, grid: { display: false } },
    y: { title: { display: Boolean(yTitle), text: yTitle } },
  },
});
