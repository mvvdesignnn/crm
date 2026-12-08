import type { CSSProperties } from 'react';
import type { StageColor } from '../shared/stages';
import { uiText } from '../shared/typography';

type DistributionSegment = { id: string; label: string; color: StageColor; value: number };
const percent = new Intl.NumberFormat('ru-RU', { style: 'percent', maximumFractionDigits: 1 });
const quantity = new Intl.NumberFormat('ru-RU');

export function DistributionChart({ label, segments, selected, onSelect }: {
  label: string;
  segments: DistributionSegment[];
  selected: string | null;
  onSelect: (id: string) => void;
}) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  if (!total) return null;
  let accumulated = 0;
  const slices = segments.map((segment) => {
    const start = accumulated / total;
    accumulated += segment.value;
    return { ...segment, start, end: accumulated / total };
  });
  return <div className="distribution-chart" role="group" aria-label={label}>
    <div className="distribution-donut" aria-hidden="true">
      <div className="distribution-ring">
        {slices.filter(({ value }) => value > 0).map(({ id, color, start, end }) => (
          <span key={id} data-stage-color={color} data-muted={selected !== null && selected !== id || undefined}
            style={{ '--slice-start': `${start}turn`, '--slice-end': `${end}turn` } as CSSProperties} />
        ))}
      </div>
      <div className="distribution-total">
        <strong>{quantity.format(total)}</strong>
        <span>Всего</span>
      </div>
    </div>
    <div className="distribution-legend">
      {segments.map(({ id, label, value, color }) => {
        const ratio = value / total;
        const share = ratio > 0 && ratio < 0.001 ? '< 0,1\u00a0%' : percent.format(ratio);
        return <button type="button" className="distribution-status" key={id}
          aria-label={uiText(`${label}: ${quantity.format(value)}, ${share}`)}
          aria-pressed={selected === id} disabled={value === 0} onClick={() => onSelect(id)}>
          <span data-stage-color={color} className="stage-swatch" aria-hidden="true" />
          <span>{label}</span>
          <strong>{quantity.format(value)}</strong>
          <span className="distribution-share">{share}</span>
        </button>;
      })}
    </div>
  </div>;
}
