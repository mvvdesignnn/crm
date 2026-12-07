import { useState } from 'react';
import { ArrowUpRight, BarChart3, BriefcaseBusiness, ChartColumn, List, ListChecks } from 'lucide-react';
import { Segments } from '../components/ui/segments';
import { crmAnalytics, outcomeBuckets, periodRange, type DateRange, type DealOutcome, type Period } from '../shared/analytics';
import { money, displayDate } from '../shared/domain';
import { countLabel, uiText } from '../shared/typography';
import { clientLabel, useHub } from './hub';
import { Empty, PageTitle } from './primitives';
import { StageLabel } from './StageLabel';
import { OutcomeChart, outcomeRange, type OutcomeMeasure } from './OutcomeChart';

const periods = [7, 30, 90, 'all'] as const;

export function Analytics() {
  const { data, select, navigate } = useHub();
  const [period, setPeriod] = useState<Period>(30);
  const [customOpen, setCustomOpen] = useState(false);
  const [stageId, setStageId] = useState<string | null>(null);
  const [resultsView, setResultsView] = useState<'list' | 'chart'>('list');
  const [measure, setMeasure] = useState<OutcomeMeasure>('count');
  const [bucketKey, setBucketKey] = useState<string | null>(null);
  const stats = crmAnalytics(data, period);
  const buckets = resultsView === 'chart' && stats.results.length
    ? outcomeBuckets(stats.results, period === 'all' ? undefined : stats.range) : [];
  const selectedBucket = buckets.find(({ start }) => start === bucketKey);
  const selectedResults = selectedBucket?.results.filter(({ deal }) => measure === 'count' || deal.outcome === 'won') ?? [];
  const activeStage = stats.funnel.find((row) => row.stage.id === stageId);
  const maxCount = Math.max(1, ...stats.funnel.map((row) => row.count));
  const customSelected = typeof period === 'object';

  function applyPeriod(value: Period) {
    setPeriod(value);
    setBucketKey(null);
  }

  return <>
    <PageTitle title="Аналитика" />
    <section className="panel analytics-summary" aria-labelledby="outcome-title">
      <div className="section-heading">
        <div>
          <h2 id="outcome-title"><BarChart3 size={20} /> {uiText('Результаты за период')}</h2>
          <p aria-live="polite">{period === 'all' ? 'Все итоговые сделки, включая архивные' : outcomeRange(stats.range.startKey, stats.range.endKey)}</p>
        </div>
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
    </section>
    <div className="analytics-grid">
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
          <Segments label="Вид результатов сделок" value={resultsView} className="view-toggle">
            <button type="button" title="Список" aria-label="Список" aria-pressed={resultsView === 'list'}
              className={resultsView === 'list' ? 'selected' : ''} onClick={() => setResultsView('list')}>
              <List size={17} />
            </button>
            <button type="button" title="Диаграмма" aria-label="Диаграмма" aria-pressed={resultsView === 'chart'}
              className={resultsView === 'chart' ? 'selected' : ''} onClick={() => setResultsView('chart')}>
              <ChartColumn size={17} />
            </button>
          </Segments>
        </div>
        {resultsView === 'chart' && <OutcomeChart buckets={buckets} measure={measure} onMeasureChange={setMeasure}
          selected={selectedResults.length ? bucketKey : null} onSelect={(key) => setBucketKey(bucketKey === key ? null : key)} />}
        {stats.results.length === 0 ? <Empty title="Пока нет результатов" text={uiText('Заверши сделку или выбери другой период')} />
          : resultsView === 'list' ? <ResultList results={stats.results} /> : selectedBucket && selectedResults.length > 0 && <div className="outcome-selection">
            <h3>{outcomeRange(selectedBucket.start, selectedBucket.end)}</h3>
            <ResultList results={selectedResults} />
          </div>}
      </section>
    </div>
  </>;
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
