import { fmt } from '../../utils/format';
import { clusterColor, gradientCss, SCALES, VAR_UNIT, type Variable } from './colors';

export function ScaleLegend({ variable, domain }: { variable: Variable; domain: [number, number] }) {
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => domain[0] + (domain[1] - domain[0]) * f);
  return (
    <div className="legend" aria-label={`Thang màu từ ${fmt(domain[0], 1)} đến ${fmt(domain[1], 1)} ${VAR_UNIT[variable]}`}>
      <div className="legend-bar" style={{ background: gradientCss(SCALES[variable]) }} />
      <div className="legend-ticks">{ticks.map((t) => <span key={t}>{fmt(t, 1)}</span>)}</div>
    </div>
  );
}

export function ClusterLegend({ labels }: { labels: number[] }) {
  return (
    <div className="legend-cats">
      {labels.map((l) => <span key={l}><i style={{ background: clusterColor(l) }} />{l < 0 ? 'Nhiễu' : `Cụm ${l + 1}`}</span>)}
    </div>
  );
}
