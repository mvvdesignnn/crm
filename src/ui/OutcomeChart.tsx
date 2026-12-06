import type { CSSProperties } from 'react';
import type { outcomeBuckets } from '../shared/analytics';
import { displayDate } from '../shared/domain';
import { uiText } from '../shared/typography';

export function outcomeRange(start: string, end: string) {
  if (!start) return 'Без даты результата';
  if (start === end) return displayDate(start);
  return `${displayDate(start)} — ${displayDate(end)}`;
}

const shortDate = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
type Bucket = ReturnType<typeof outcomeBuckets>[number];

export function OutcomeChart({ buckets, selected, onSelect }: {
  buckets: Bucket[];
  selected: string | null;
  onSelect: (key: string) => void;
}) {
  const max = Math.max(1, ...buckets.map(({ results }) => results.length));

  return <div className="outcome-chart" role="group" aria-label="Диаграмма результатов сделок">
    <div className="outcome-legend" aria-hidden="true">
      <span data-stage-color="green"><i /> Завершено</span>
      <span data-stage-color="red"><i /> Отказы</span>
    </div>
    <div className="outcome-plot" style={{ '--columns': buckets.length } as CSSProperties}>
      {buckets.map(({ start, end, results }) => {
        const won = results.filter(({ stage }) => stage.kind === 'won').length;
        const lost = results.length - won;
        const label = uiText(`${outcomeRange(start, end)}. Завершено: ${won}. Отказы: ${lost}`);
        return <button type="button" className="outcome-column" key={start}
          disabled={!results.length} aria-pressed={selected === start} aria-label={label} title={label}
          onClick={() => onSelect(start)}>
          <span className="outcome-column-plot" aria-hidden="true">
            <span className="outcome-column-count">{results.length}</span>
            <span className="outcome-column-bar" style={{ height: `${64 * results.length / max}px` }}>
              {lost > 0 && <i data-stage-color="red" style={{ flexGrow: lost }} />}
              {won > 0 && <i data-stage-color="green" style={{ flexGrow: won }} />}
            </span>
          </span>
          <span className="outcome-column-label" aria-hidden="true">
            {start ? shortDate.formatRange(new Date(start), new Date(end)) : uiText('Без даты')}
          </span>
        </button>;
      })}
    </div>
  </div>;
}
