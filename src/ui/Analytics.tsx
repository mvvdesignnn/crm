import { useState } from 'react';
import { ArrowUpRight, BarChart3, BriefcaseBusiness, ListChecks } from 'lucide-react';
import { Segments } from '../components/ui/segments';
import { crmAnalytics, type Period } from '../shared/analytics';
import { money, displayDate } from '../shared/domain';
import { countLabel, uiText } from '../shared/typography';
import { clientLabel, useHub } from './hub';
import { Empty, PageTitle } from './primitives';
import { StageLabel } from './StageLabel';

const periods = [7, 30, 90, 'all'] as const;

export function Analytics() {
  const { data, select, navigate } = useHub();
  const [period, setPeriod] = useState<Period>(30);
  const [stageId, setStageId] = useState<string | null>(null);
  const stats = crmAnalytics(data, period);
  const activeStage = stats.funnel.find((row) => row.stage.id === stageId);
  const maxCount = Math.max(1, ...stats.funnel.map((row) => row.count));
  return <>
    <PageTitle title="Аналитика" />
    <section className="panel analytics-summary" aria-labelledby="outcome-title">
      <div className="section-heading">
        <div>
          <h2 id="outcome-title"><BarChart3 size={20} /> {uiText('Результаты за период')}</h2>
          <p>{period === 'all' ? 'Все итоговые сделки, включая архивные' : `${displayDate(stats.startKey)} — ${displayDate(stats.nowKey)}`}</p>
        </div>
        <Segments label="Период результатов" value={String(period)}>
          {periods.map((item) => <button key={item} aria-pressed={period === item}
            className={period === item ? 'selected' : ''} onClick={() => setPeriod(item)}>
            {item === 'all' ? 'Всё время' : countLabel(item, ['день', 'дня', 'дней'])}
          </button>)}
        </Segments>
      </div>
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
        <ul className="analytics-stages">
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
        </ul>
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
        </div>
        {stats.results.length ? <ul>
          {stats.results.map(({ deal, stage, date }) => <li key={deal.id}>
            <button className="analytics-deal analytics-result-row" onClick={() => select({ kind: 'deal', id: deal.id })}>
              <span className="analytics-result-main">
                <strong>{uiText(deal.title)}</strong>
                <span className="analytics-result-client">
                  <small>{uiText(clientLabel(data, deal.clientId))}</small>
                  <StageLabel stage={stage} />
                </span>
                <small>{date ? displayDate(date) : 'Без даты результата'}</small>
              </span>
              <strong className="analytics-result-amount">{money(deal.amount)}</strong>
            </button>
          </li>)}
        </ul> : <Empty title="Пока нет результатов" text={uiText("Заверши сделку или выбери другой период")} />}
      </section>
    </div>
  </>;
}
