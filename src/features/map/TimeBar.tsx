import { useEffect, useId } from 'react';
import { Button } from '../../components/Button';
import { fmtMonth } from '../../utils/format';
import { SEASONS, type Season } from '../../utils/seasons';

/** F6.6 thanh trượt tháng + nút phát; N1 lọc nhanh mùa gió. */
export function TimeBar({ months, month, onMonth, playing, onPlaying, season, onSeason }: {
  months: string[]; month: string; onMonth: (m: string) => void; playing: boolean; onPlaying: (p: boolean) => void; season: Season; onSeason: (s: Season) => void;
}) {
  const id = useId();
  const idx = Math.max(0, months.indexOf(month));
  useEffect(() => {
    if (!playing || months.length < 2) return;
    const t = setInterval(() => onMonth(months[(months.indexOf(month) + 1) % months.length]), 1000);
    return () => clearInterval(t);
  }, [playing, month, months, onMonth]);
  return (
    <div className="timebar" role="group" aria-label="Chọn thời gian">
      <Button variant={playing ? 'secondary' : 'primary'} iconOnly icon={playing ? 'pause' : 'play'} onClick={() => onPlaying(!playing)} disabled={months.length < 2}>
        {playing ? 'Dừng' : 'Phát tự động qua các tháng'}
      </Button>
      <div>
        <label htmlFor={id} className="sr-only">Tháng</label>
        <input id={id} type="range" className="range" min={0} max={Math.max(0, months.length - 1)} value={idx} step={1}
          aria-valuetext={fmtMonth(month)} onChange={(e) => { onPlaying(false); onMonth(months[Number(e.target.value)]); }} disabled={!months.length} />
        <div className="row-between text-small text-muted">
          <span>{months[0] ? fmtMonth(months[0]) : ''}</span>
          <span className="month-label" aria-live="polite">{fmtMonth(month)}</span>
          <span>{months.length ? fmtMonth(months[months.length - 1]) : ''}</span>
        </div>
      </div>
      <div className="timebar-seasons" role="group" aria-label="Lọc theo mùa gió">
        {SEASONS.map((s) => (
          <button key={s.id} type="button" className="season-chip" aria-pressed={season === s.id} onClick={() => onSeason(s.id)}>{s.label}</button>
        ))}
      </div>
    </div>
  );
}
