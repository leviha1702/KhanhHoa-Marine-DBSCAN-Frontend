import { Scatter } from 'react-chartjs-2';
import type { MonthValues } from '../../services/types';
import { clusterColor } from '../map/colors';
import { baseOptions } from './setup';

/** F6.9 Biểu đồ tán xạ T-S: trục ngang độ mặn, trục dọc nhiệt độ, tô màu theo cụm. */
export default function TsChart({ values, labels, selected, onSelect }: { values: MonthValues; labels: number[]; selected: number | null; onSelect: (i: number) => void }) {
  const groups = [...new Set(labels)].sort((a, b) => a - b);
  const data = {
    datasets: groups.map((g) => ({
      label: g < 0 ? 'Nhiễu' : `Cụm ${g + 1}`,
      data: labels.map((l, i) => (l === g ? { x: values.s[i], y: values.t[i], i } : null)).filter(Boolean) as { x: number; y: number; i: number }[],
      backgroundColor: clusterColor(g),
      pointRadius: (ctx: { raw: unknown }) => ((ctx.raw as { i: number }).i === selected ? 6 : 2.5),
      pointBorderColor: (ctx: { raw: unknown }) => ((ctx.raw as { i: number }).i === selected ? '#111' : 'transparent'),
    })),
  };
  const options = {
    ...baseOptions('Nhiệt độ (°C)', 'Độ mặn (PSU)'),
    onClick: (_e: unknown, els: { datasetIndex: number; index: number }[]) => {
      const el = els[0];
      if (el) onSelect(data.datasets[el.datasetIndex].data[el.index].i);
    },
  };
  return <Scatter data={data as never} options={options as never} aria-label="Biểu đồ tán xạ nhiệt độ - độ mặn" role="img" />;
}
