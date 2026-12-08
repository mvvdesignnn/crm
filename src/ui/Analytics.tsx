import { useState } from 'react';
import { ArrowUpRight, BarChart3, BriefcaseBusiness, ChartColumn, ChartPie, List, ListChecks } from 'lucide-react';
import { Segments } from '../components/ui/segments';
import { crmAnalytics, outcomeBuckets, periodRange, taskAnalytics, type DateRange, type DealOutcome, type Period } from '../shared/analytics';
import { money, displayDate } from '../shared/domain';
import { countLabel, uiText } from '../shared/typography';
import { clientLabel, useHub } from './hub';
import { Empty, PageTitle } from './primitives';
import { StageLabel } from './StageLabel';
import { OutcomeChart, outcomeRange, type OutcomeMeasure } from './OutcomeChart';
import { TaskAnalyticsChart, type TaskScope } from './TaskAnalyticsChart';
import { DistributionChart } from './DistributionChart';

const periods = [7, 30, 90, 'all'] as const;
type ReportView = 'list' | 'chart' | 'pie';

export function Analytics() {
  const { data, select, navigate } = useHub();
  const [subject, setSubject] = useState<'deals' | 'tasks'>('deals');
  const [period, setPeriod] = useState<Period>(30);
  const [customOpen, setCustomOpen] = useState(false);
  const [stageId, setStageId] = useState<string | null>(null);
  const [resultsView, setResultsView] = useState<ReportView>('list');
  const [taskView, setTaskView] = useState<ReportView>('list');
  const [taskScope, setTaskScope] = useState<TaskScope>('all');
  const [taskBucketKey, setTaskBucketKey] = useState<string | null>(null);
  const [measure, setMeasure] = useState<OutcomeMeasure>('count');
  const [bucketKey, setBucketKey] = useState<string | null>(null);
  const stats = crmAnalytics(data, period);
  const buckets = resultsView === 'chart' && stats.results.length
    ? outcomeBuckets(stats.results, period === 'all' ? undefined : stats.range) : [];
  const selectedBucket = buckets.find(({ start }) => start === bucketKey);
  const selectedResults = selectedBucket?.results.filter(({ deal }) => measure === 'count' || deal.outcome === 'won') ?? [];
  const selectedOutcome = resultsView === 'pie' && bucketKey
    ? stats.results.filter(({ deal }) => deal.outcome === bucketKey) : [];
  const activeStage = stats.funnel.find((row) => row.stage.id === stageId);
  const maxCount = Math.max(1, ...stats.funnel.map((row) => row.count));
  const customSelected = typeof period === 'object';
  const taskReport = subject === 'tasks' ? taskAnalytics(data, period) : null;

  function applyPeriod(value: Period) {
    setPeriod(value);
    setBucketKey(null);
    setTaskBucketKey(null);
  }

  return <>
    <PageTitle title="Аналитика">
      <Segments label="Вид аналитики" value={subject}>
        <button type="button" aria-pressed={subject === 'deals'} className={subject === 'deals' ? 'selected' : ''}
          onClick={() => setSubject('deals')}>Сделки</button>
        <button type="button" aria-pressed={subject === 'tasks'} className={subject === 'tasks' ? 'selected' : ''}
          onClick={() => setSubject('tasks')}>Задачи</button>
      </Segments>
    </PageTitle>
    <section className={taskReport ? 'panel analytics-summary analytics-task-summary' : 'panel analytics-summary'} aria-labelledby="outcome-title">
      <div className="section-heading">
        <div>
          <h2 id="outcome-title"><BarChart3 size={20} /> {subject === 'tasks' ? 'Задачи за период' : 'Результаты за период'}</h2>
          <p aria-live="polite">{period !== 'all' ? outcomeRange(stats.range.startKey, stats.range.endKey)
            : subject === 'tasks' ? 'Всё время' : 'Все итоговые сделки, включая архивные'}</p>
        </div>
        {taskReport && <ReportViewToggle label="Вид аналитики задач" listLabel="Таблица" value={taskView}
          onChange={(value) => { setTaskView(value); setTaskBucketKey(null); }} />}
        <Segments label="Период результатов" value={customSelected ? 'custom' : String(period)}>
          {periods.map((item) => <button type="button" key={item} aria-pressed={period === item}
            className={period === item ? 'selected' : ''} onClick={() => { applyPeriod(item); setCustomOpen(false); }}>
            {item === 'all' ? 'Всё время' : countLabel(item, ['день', 'дня', 'дней'])}
          </button>)}
          <button type="button" className={customSelected ? 'selected' : ''} aria-pressed={customSelected}
            aria-expanded={customOpen} aria-controls={customOpen ? 'analytics-period-form' : undefined}
            onClick={() => setCustomOpen((open) => !open)}>Свой период</button>
        </Segments>
      </div>
      {customOpen && <CustomPeriodForm initial={period === 'all' ? periodRange(30) : stats.range} onApply={applyPeriod} />}
      {taskReport ? <>
        {taskView === 'list' ? <TaskReport report={taskReport} />
          : <TaskAnalyticsChart results={taskReport.results} range={period === 'all' ? undefined : stats.range} mode={taskView}
              scope={taskScope} onScopeChange={(value) => { setTaskScope(value); setTaskBucketKey(null); }}
              selected={taskBucketKey} onSelect={(key) => setTaskBucketKey(taskBucketKey === key ? null : key)} />}
        <TaskReportHint undatedCompletions={taskReport.undatedCompletions} allTime={period === 'all'} />
      </> : <>
      <dl className="analytics-metrics">
        <div><dt>{uiText('Сумма завершённых сделок')}</dt><dd>{money(stats.wonAmount)}</dd></div>
        <div><dt>Завершено</dt><dd>{stats.won}</dd></div>
        <div><dt>Отказы</dt><dd>{stats.lost}</dd></div>
        <div><dt>{uiText('Доля успешных')}</dt><dd>{stats.winRate === null ? '—' : `${stats.winRate}\u00a0%`}</dd></div>
      </dl>
      <p className="analytics-hint" aria-live="polite">
        {uiText('Доля успешных — число завершённых сделок, делённое на сумму завершённых сделок и отказов')}
        {period !== 'all' && stats.undated > 0 && <>
          {uiText(`. Без даты результата: ${stats.undated}, они видны за всё время`)}
        </>}
      </p>
      </>}
    </section>
    {subject === 'deals' && <div className="analytics-grid">
      <section className="panel analytics-pipeline" aria-labelledby="pipeline-title" data-scroll-enter>
        <div className="section-heading">
          <div>
            <h2 id="pipeline-title"><BriefcaseBusiness size={20} /> Воронка сейчас</h2>
            <p>{uiText('Активные сделки по этапам')}</p>
          </div>
          <button className="text-button" onClick={() => navigate('deals')}>{uiText('К сделкам')} <ArrowUpRight size={16} /></button>
        </div>
        {stats.funnel.length ? <ul className="analytics-stages">
          {stats.funnel.map(({ stage, amount, count, noTask }) => <li key={stage.id}>
            <button type="button" className="analytics-stage-row" aria-pressed={activeStage?.stage.id === stage.id}
              onClick={() => setStageId(activeStage?.stage.id === stage.id ? null : stage.id)}>
              <StageLabel stage={stage} />
              <span>{countLabel(count, ['сделка', 'сделки', 'сделок'])}</span>
              <strong>{money(amount)}</strong>
              <span className="analytics-bar" aria-hidden="true"><i style={{ transform: `scaleX(${count / maxCount})` }} /></span>
              {noTask > 0 && <small>{uiText(`Без задач: ${noTask}`)}</small>}
            </button>
          </li>)}
        </ul> : <Empty title="Пока нет рабочих этапов" text={uiText('Добавь этап в разделе «Сделки»')} />}
        {activeStage && <div className="analytics-breakdown">
          <h3>{uiText(activeStage.stage.name)}</h3>
          {activeStage.deals.length ? activeStage.deals.map((deal) => (
            <button key={deal.id} className="analytics-deal" onClick={() => select({ kind: 'deal', id: deal.id })}>
              <span><strong>{uiText(deal.title)}</strong><small>{uiText(clientLabel(data, deal.clientId))}</small></span>
              <span>{money(deal.amount)} <ArrowUpRight size={16} /></span>
            </button>
          )) : <p className="muted">{uiText('На этапе пока нет сделок')}</p>}
        </div>}
      </section>
      <section className="panel analytics-results" aria-labelledby="result-list-title" data-scroll-enter>
        <div className="section-heading">
          <div>
            <h2 id="result-list-title"><ListChecks size={20} /> Результаты сделок</h2>
            <p>{countLabel(stats.results.length, ['итоговая сделка', 'итоговые сделки', 'итоговых сделок'])}</p>
          </div>
          <ReportViewToggle label="Вид результатов сделок" listLabel="Список" value={resultsView}
            onChange={(value) => { setResultsView(value); setBucketKey(null); }} />
        </div>
        {resultsView === 'chart' && <OutcomeChart buckets={buckets} measure={measure} onMeasureChange={setMeasure}
          selected={selectedResults.length ? bucketKey : null} onSelect={(key) => setBucketKey(bucketKey === key ? null : key)} />}
        {resultsView === 'pie' && <DistributionChart label="Круговая диаграмма результатов сделок" selected={selectedOutcome.length ? bucketKey : null}
          segments={[
            { id: 'won', label: 'Завершено', color: 'green', value: stats.won },
            { id: 'lost', label: 'Отказы', color: 'red', value: stats.lost },
          ]} onSelect={(key) => setBucketKey(bucketKey === key ? null : key)} />}
        {stats.results.length === 0 ? <Empty title="Пока нет результатов" text={uiText('Заверши сделку или выбери другой период')} />
          : resultsView === 'list' ? <ResultList results={stats.results} /> : selectedBucket && selectedResults.length > 0 && <div className="outcome-selection">
            <h3>{outcomeRange(selectedBucket.start, selectedBucket.end)}</h3>
            <ResultList results={selectedResults} />
          </div>}
        {selectedOutcome.length > 0 && <div className="outcome-selection">
          <h3>{bucketKey === 'won' ? 'Завершённые сделки' : 'Отказы'}</h3>
          <ResultList results={selectedOutcome} />
        </div>}
      </section>
    </div>}
  </>;
}

function ReportViewToggle({ label, listLabel, value, onChange }: {
  label: string; listLabel: string; value: ReportView; onChange: (value: ReportView) => void;
}) {
  return <Segments label={label} value={value} className="view-toggle">
    <button type="button" title={listLabel} aria-label={listLabel} aria-pressed={value === 'list'}
      className={value === 'list' ? 'selected' : ''} onClick={() => onChange('list')}>
      <List size={17} />
    </button>
    <button type="button" title="Столбчатая диаграмма" aria-label="Столбчатая диаграмма" aria-pressed={value === 'chart'}
      className={value === 'chart' ? 'selected' : ''} onClick={() => onChange('chart')}>
      <ChartColumn size={17} />
    </button>
    <button type="button" title="Круговая диаграмма" aria-label="Круговая диаграмма" aria-pressed={value === 'pie'}
      className={value === 'pie' ? 'selected' : ''} onClick={() => onChange('pie')}>
      <ChartPie size={17} />
    </button>
  </Segments>;
}

function TaskReport({ report }: { report: ReturnType<typeof taskAnalytics> }) {
  const { groups: { personal, work } } = report;
  return (
    <div className="task-report-scroll">
      <table className="task-report" aria-label="Статистика личных и рабочих задач">
        <thead>
          <tr><th scope="col">Задачи</th><th scope="col">Выполнено</th><th scope="col">Открыто</th><th scope="col">Просрочено</th></tr>
        </thead>
        <tbody>
          <tr><th scope="row">Личные</th><td>{personal.completed}</td><td>{personal.open}</td><td>{personal.overdue}</td></tr>
          <tr><th scope="row">Рабочие</th><td>{work.completed}</td><td>{work.open}</td><td>{work.overdue}</td></tr>
        </tbody>
        <tfoot>
          <tr><th scope="row">Всего</th><td>{personal.completed + work.completed}</td>
            <td>{personal.open + work.open}</td><td>{personal.overdue + work.overdue}</td></tr>
        </tfoot>
      </table>
    </div>
  );
}

function TaskReportHint({ undatedCompletions, allTime }: { undatedCompletions: number; allTime: boolean }) {
  return <p className="analytics-hint">
      {uiText(allTime
        ? 'Открытые задачи включают задачи без срока. Просроченные показаны отдельно'
        : 'Выполненные считаются по дате выполнения, открытые и просроченные — по сроку')}
      {!allTime && undatedCompletions > 0 && <>
        <br />
        {uiText(`Задачи без даты выполнения (${undatedCompletions}) видны в отчёте «Всё время»`)}
      </>}
    </p>;
}

function CustomPeriodForm({ initial, onApply }: { initial: DateRange; onApply: (value: DateRange) => void }) {
  const [startKey, setStartKey] = useState(initial.startKey);
  const [endKey, setEndKey] = useState(initial.endKey);
  const [invalidOrder, setInvalidOrder] = useState(false);

  return <form id="analytics-period-form" className="analytics-period-form" onSubmit={(event) => {
    event.preventDefault();
    if (startKey > endKey) {
      setInvalidOrder(true);
      return;
    }
    setInvalidOrder(false);
    onApply({ startKey, endKey });
  }}>
    <label className="field">
      <span>{uiText('Дата начала')}</span>
      <input type="date" required min="0001-01-01" max="9999-12-31" value={startKey}
        onChange={(event) => { setStartKey(event.target.value); setInvalidOrder(false); }} />
    </label>
    <label className="field">
      <span>{uiText('Дата окончания')}</span>
      <input type="date" required min="0001-01-01" max="9999-12-31" value={endKey}
        aria-invalid={invalidOrder || undefined} aria-describedby={invalidOrder ? 'analytics-period-error' : undefined}
        onChange={(event) => { setEndKey(event.target.value); setInvalidOrder(false); }} />
    </label>
    <button type="submit" className="secondary">Показать</button>
    {invalidOrder && <p id="analytics-period-error" role="alert">{uiText('Дата окончания должна быть не раньше даты начала')}</p>}
  </form>;
}

function ResultList({ results }: { results: DealOutcome[] }) {
  const { data, select } = useHub();
  return <ul>
    {results.map(({ deal, stage, date }) => <li key={deal.id}>
      <button className="analytics-deal analytics-result-row" onClick={() => select({ kind: 'deal', id: deal.id })}>
        <span className="analytics-result-main">
          <strong>{uiText(deal.title)}</strong>
          <span className="analytics-result-client">
            <small>{uiText(clientLabel(data, deal.clientId))}</small>
            <StageLabel stage={stage} outcome={deal.outcome} />
          </span>
          <small>{date ? displayDate(date) : 'Без даты результата'}</small>
        </span>
        <strong className="analytics-result-amount">{money(deal.amount)}</strong>
      </button>
    </li>)}
  </ul>;
}
