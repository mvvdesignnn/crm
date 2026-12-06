import type { CSSProperties } from 'react';
import { Segments } from '../components/ui/segments';
import { outcomeMetrics, type outcomeBuckets } from '../shared/analytics';
import { displayDate, money } from '../shared/domain';
import { uiText } from '../shared/typography';

export function outcomeRange(start: string, end: string) {
  if (!start) return 'Без даты результата';
  if (start === end) return displayDate(start);
  return `${displayDate(start)} — ${displayDate(end)}`;
}

const shortDate = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const compactAmount = new Intl.NumberFormat('ru-RU', { notation: 'compact', maximumFractionDigits: 2 });
const measures = [{ id: 'count', label: 'Количество' }, { id: 'amount', label: 'Сумма' }] as const;
type Bucket = ReturnType<typeof outcomeBuckets>[number];
export type OutcomeMeasure = (typeof measures)[number]['id'];

export function OutcomeChart({ buckets, measure, onMeasureChange, selected, onSelect }: {
  buckets: Bucket[];
  measure: OutcomeMeasure;
  onMeasureChange: (measure: OutcomeMeasure) => void;
  selected: string | null;
  onSelect: (key: string) => void;
}) {
  const showRevenue = measure === 'amount';
  const columns = buckets.map((bucket) => {
    const metrics = outcomeMetrics(bucket.results);
    return { ...bucket, ...metrics, value: showRevenue ? metrics.wonAmount : bucket.results.length };
  });
  const max = Math.max(1, ...columns.map(({ value }) => value));

  return <div className="outcome-chart" role="group" aria-label="Диаграмма результатов сделок">
    <div className="outcome-chart-tools">
      <Segments label="Показатель диаграммы" value={measure} className="outcome-measures">
        {measures.map(({ id, label }) => <button type="button" key={id} aria-pressed={measure === id}
          className={measure === id ? 'selected' : ''} onClick={() => onMeasureChange(id)}>{label}</button>)}
      </Segments>
      <div className="outcome-legend" aria-hidden="true">
        {showRevenue ? <span data-stage-color="green"><i /> Выручка, ₽</span> : <>
          <span data-stage-color="green"><i /> Завершено</span>
          <span data-stage-color="red"><i /> Отказы</span>
        </>}
      </div>
    </div>
    {columns.length > 0 && <div className="outcome-plot" style={{ '--columns': columns.length } as CSSProperties}>
      {columns.map(({ start, end, results, won, lost, value }) => {
        const detail = showRevenue ? `Выручка по завершённым сделкам: ${money(value)}` : `Завершено: ${won}. Отказы: ${lost}`;
        const label = uiText(`${outcomeRange(start, end)}. ${detail}`);
        return <button type="button" className="outcome-column" key={start}
          disabled={showRevenue ? won === 0 : results.length === 0} aria-pressed={selected === start} aria-label={label} title={label}
          onClick={() => onSelect(start)}>
          <span className="outcome-column-plot" aria-hidden="true">
            <span className="outcome-column-value">{showRevenue ? compactAmount.format(value / 100) : value}</span>
            <span className="outcome-column-bar" style={{ height: `${64 * value / max}px` }}>
              {!showRevenue && lost > 0 && <i data-stage-color="red" style={{ flexGrow: lost }} />}
              {won > 0 && <i data-stage-color="green" style={{ flexGrow: won }} />}
            </span>
          </span>
          <span className="outcome-column-label" aria-hidden="true">
            {start ? shortDate.formatRange(new Date(start), new Date(end)) : uiText('Без даты')}
          </span>
        </button>;
      })}
    </div>}
  </div>;
}
