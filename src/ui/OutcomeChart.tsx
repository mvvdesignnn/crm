import type { CSSProperties } from 'react';
import { Segments } from '../components/ui/segments';
import { outcomeMetrics, type outcomeBuckets } from '../shared/analytics';
import { displayDate, money } from '../shared/domain';
import type { StageColor } from '../shared/stages';
import { uiText } from '../shared/typography';

export function outcomeRange(start: string, end: string, undated = 'Без даты результата') {
  if (!start) return undated;
  if (start === end) return displayDate(start);
  return `${displayDate(start)} — ${displayDate(end)}`;
}

const shortDate = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const compactAmount = new Intl.NumberFormat('ru-RU', { notation: 'compact', maximumFractionDigits: 2 });
const measures = [{ id: 'count', label: 'Количество' }, { id: 'amount', label: 'Сумма' }] as const;
type Bucket = ReturnType<typeof outcomeBuckets>[number];
export type OutcomeMeasure = (typeof measures)[number]['id'];
type Series = { color: StageColor; label: string };
type ChartColumn = {
  start: string;
  end: string;
  value: number;
  displayValue?: string;
  disabled?: boolean;
  label: string;
  segments: { color: StageColor; value: number }[];
};

export function OutcomeChart({ buckets, measure, onMeasureChange, selected, onSelect }: {
  buckets: Bucket[];
  measure: OutcomeMeasure;
  onMeasureChange: (measure: OutcomeMeasure) => void;
  selected: string | null;
  onSelect: (key: string) => void;
}) {
  const showRevenue = measure === 'amount';
  const series: Series[] = showRevenue
    ? [{ color: 'green', label: 'Выручка, ₽' }]
    : [{ color: 'green', label: 'Завершено' }, { color: 'red', label: 'Отказы' }];
  const columns = buckets.map(({ start, end, results }): ChartColumn => {
    const { won, lost, wonAmount } = outcomeMetrics(results);
    const detail = showRevenue ? `Выручка по завершённым сделкам: ${money(wonAmount)}` : `Завершено: ${won}. Отказы: ${lost}`;
    return {
      start, end,
      value: showRevenue ? wonAmount : results.length,
      displayValue: showRevenue ? compactAmount.format(wonAmount / 100) : undefined,
      disabled: showRevenue ? won === 0 : results.length === 0,
      label: `${outcomeRange(start, end)}. ${detail}`,
      segments: [{ color: 'red', value: showRevenue ? 0 : lost }, { color: 'green', value: won }],
    };
  });

  return <div className="outcome-chart" role="group" aria-label="Диаграмма результатов сделок">
    <div className="outcome-chart-tools">
      <Segments label="Показатель диаграммы" value={measure} className="outcome-measures">
        {measures.map(({ id, label }) => <button type="button" key={id} aria-pressed={measure === id}
          className={measure === id ? 'selected' : ''} onClick={() => onMeasureChange(id)}>{label}</button>)}
      </Segments>
      <ChartLegend series={series} />
    </div>
    <ChartColumns columns={columns} selected={selected} onSelect={onSelect} />
  </div>;
}

export function ChartLegend({ series }: { series: Series[] }) {
  return <div className="outcome-legend" aria-hidden="true">
    {series.map(({ color, label }) => <span key={color} data-stage-color={color}><i /> {uiText(label)}</span>)}
  </div>;
}

export function ChartColumns({ columns, selected, onSelect }: {
  columns: ChartColumn[];
  selected: string | null;
  onSelect: (key: string) => void;
}) {
  if (!columns.length) return null;
  const max = Math.max(1, ...columns.map(({ value }) => value));
  return <div className="outcome-plot" style={{ '--columns': columns.length } as CSSProperties}>
    {columns.map(({ start, end, value, displayValue, disabled, label, segments }) => (
      <button type="button" className="outcome-column" key={start} disabled={disabled}
        aria-pressed={selected === start} aria-label={uiText(label)} title={uiText(label)}
        onClick={() => onSelect(start)}>
        <span className="outcome-column-plot" aria-hidden="true">
          <span className="outcome-column-value">{displayValue ?? value}</span>
          <span className="outcome-column-bar" style={{ height: `${64 * value / max}px` }}>
            {segments.map(({ color, value }) => value > 0 && <i key={color} data-stage-color={color} style={{ flexGrow: value }} />)}
          </span>
        </span>
        <span className="outcome-column-label" aria-hidden="true">
          {start ? shortDate.formatRange(new Date(start), new Date(end)) : uiText('Без даты')}
        </span>
      </button>
    ))}
  </div>;
}
