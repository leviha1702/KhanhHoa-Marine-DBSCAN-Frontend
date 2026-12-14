import { useRef } from 'react';
import { Bar, Line } from 'react-chartjs-2';
import { PngButton } from '../../components/PngButton';
import type { Comparison, Method } from '../../services/types';
import { fmtMonth, MAIN_METHODS, METHOD_LABEL } from '../../utils/format';
import { baseOptions, METHOD_COLOR } from './setup';

export type MetricKey = 'silhouette' | 'davies_bouldin' | 'noise_ratio' | 'n_clusters' | 'spatial_fragments' | 'within_cluster_sd' | 'largest_cluster_ratio' | 'runtime_ms';

/** F5.3 biểu đồ đường theo tháng (mỗi phương pháp một đường) và cột giá trị trung bình. */
export default function ComparisonCharts({ data, metric, metricLabel }: { data: Comparison; metric: MetricKey; metricLabel: string }) {
  const methods = MAIN_METHODS.filter((m) => data.rows.some((r) => r.method === m));
  const line = {
    labels: data.series.map((s) => fmtMonth(s.month)),
    datasets: methods.map((m: Method) => ({
      label: METHOD_LABEL[m], borderColor: METHOD_COLOR[m], backgroundColor: METHOD_COLOR[m], pointRadius: 2, borderWidth: 2,
      data: data.series.map((s) => (s.values[m]?.[metric] ?? null) as number | null), spanGaps: true,
    })),
  };
  const bar = {
    labels: methods.map((m) => METHOD_LABEL[m]),
    datasets: [{ label: `${metricLabel} trung bình`, data: methods.map((m) => data.rows.find((r) => r.method === m)?.[metric] ?? null), backgroundColor: methods.map((m) => METHOD_COLOR[m]) }],
  };
  const lineRef = useRef<HTMLElement>(null);
  const barRef = useRef<HTMLElement>(null);
  return (
    <div className="grid-2 grid-main-side">
      <figure className="panel" style={{ margin: 0 }} ref={lineRef}>
        <figcaption className="panel-title"><h3 style={{ fontSize: 16 }}>{metricLabel} theo tháng</h3><PngButton target={lineRef} filename={`${metric}-theo-thang`} /></figcaption>
        <div style={{ height: 300 }}><Line data={line as never} options={baseOptions(metricLabel) as never} aria-label={`Biểu đồ đường ${metricLabel} theo tháng`} role="img" /></div>
      </figure>
      <figure className="panel" style={{ margin: 0 }} ref={barRef}>
        <figcaption className="panel-title"><h3 style={{ fontSize: 16 }}>Trung bình cả khoảng</h3><PngButton target={barRef} filename={`${metric}-trung-binh`} /></figcaption>
        <div style={{ height: 300 }}><Bar data={bar as never} options={{ ...baseOptions(metricLabel), plugins: { legend: { display: false } }, scales: { ...baseOptions(metricLabel).scales, y: { beginAtZero: true, title: { display: true, text: metricLabel } } } } as never} aria-label={`Biểu đồ cột ${metricLabel} trung bình`} role="img" /></div>
      </figure>
    </div>
  );
}
