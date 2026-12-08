import { Segments } from '../components/ui/segments';
import { periodBuckets, type DateRange, type TaskResult, type TaskStatus } from '../shared/analytics';
import { displayDate } from '../shared/domain';
import type { StageColor } from '../shared/stages';
import { countLabel, uiText } from '../shared/typography';
import { ChartColumns, ChartLegend, outcomeRange } from './OutcomeChart';
import { DistributionChart } from './DistributionChart';
import { useHub } from './hub';
import { Empty } from './primitives';

const series: { id: TaskStatus; color: StageColor; label: string }[] = [
  { id: 'completed', color: 'green', label: 'Выполнено' },
  { id: 'open', color: 'blue', label: 'Открыто' },
  { id: 'overdue', color: 'red', label: 'Просрочено' },
];
const scopes = [
  { id: 'all', label: 'Все' },
  { id: 'personal', label: 'Личные' },
  { id: 'work', label: 'Рабочие' },
] as const;
export type TaskScope = (typeof scopes)[number]['id'];

export function TaskAnalyticsChart({ results, range, scope, onScopeChange, selected, onSelect, mode }: {
  results: TaskResult[];
  range?: DateRange;
  scope: TaskScope;
  onScopeChange: (scope: TaskScope) => void;
  selected: string | null;
  onSelect: (date: string) => void;
  mode: 'chart' | 'pie';
}) {
  const { edit } = useHub();
  const scoped = scope === 'all' ? results : results.filter(({ group }) => group === scope);
  const buckets = mode === 'chart' && scoped.length ? periodBuckets(scoped, range) : [];
  const selectedBucket = buckets.find(({ start, results }) => start === selected && results.length);
  const selectedStatus = mode === 'pie' ? series.find(({ id }) => id === selected) : undefined;
  const selectedTasks = selectedBucket?.results ?? (selectedStatus ? scoped.filter(({ status }) => status === selectedStatus.id) : []);
  const selectionTitle = selectedBucket ? outcomeRange(selectedBucket.start, selectedBucket.end, 'Без даты') : selectedStatus?.label;
  const columns = buckets.map(({ start, end, results }) => {
    const counts = { completed: 0, open: 0, overdue: 0 };
    for (const { status } of results) counts[status]++;
    return {
      start, end, value: results.length, disabled: results.length === 0,
      label: `${outcomeRange(start, end, 'Без даты')}. ${series.map(({ id, label }) => `${label}: ${counts[id]}`).join('. ')}`,
      segments: [...series].reverse().map(({ id, color }) => ({ color, value: counts[id] })),
    };
  });
  return <>
    <div className="outcome-chart" role={mode === 'chart' ? 'group' : undefined}
      aria-label={mode === 'chart' ? 'Диаграмма задач' : undefined}>
      <div className="outcome-chart-tools">
        <Segments label="Категория задач на диаграмме" value={scope} className="outcome-measures">
          {scopes.map(({ id, label }) => <button type="button" key={id} aria-pressed={scope === id}
            className={scope === id ? 'selected' : ''} onClick={() => onScopeChange(id)}>{label}</button>)}
        </Segments>
        {mode === 'chart' && <ChartLegend series={series} />}
      </div>
      {!scoped.length ? <Empty title="Задач за этот период пока нет" text="Выбери другой период или категорию" />
        : mode === 'chart' ? <ChartColumns columns={columns} selected={selectedBucket?.start ?? null} onSelect={onSelect} />
          : <DistributionChart label="Круговая диаграмма задач"
              segments={series.map((item) => ({ ...item, value: scoped.filter(({ status }) => status === item.id).length }))}
              selected={selectedTasks.length ? selected : null} onSelect={onSelect} />}
    </div>
    {selectedTasks.length > 0 && <section className="outcome-selection task-chart-selection" aria-labelledby="selected-task-period">
      <h3 id="selected-task-period">{selectionTitle} · {countLabel(selectedTasks.length, ['задача', 'задачи', 'задач'])}</h3>
      <ul>
        {selectedTasks.map(({ task, group, status, date }) => {
          const label = series.find((item) => item.id === status)!;
          return <li key={task.id}>
            <button type="button" className="analytics-deal analytics-task-result" onClick={() => edit({ kind: 'task', id: task.id })}>
              <span>
                <strong>{uiText(task.title)}</strong>
                <small>{group === 'personal' ? 'Личная' : 'Рабочая'}{date && ` · ${displayDate(date)}`}</small>
              </span>
              <span className="stage-label" data-stage-color={label.color}>
                <span className="stage-swatch" aria-hidden="true" />
                <span className="stage-name">{label.label}</span>
              </span>
            </button>
          </li>;
        })}
      </ul>
    </section>}
  </>;
}
