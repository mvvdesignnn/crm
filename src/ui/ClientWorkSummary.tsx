import { ArrowUpRight, Pencil } from 'lucide-react';
import type { Client } from '../shared/types';
import { money, displayDate, paymentTotal, remainingPayment } from '../shared/domain';
import { uiText } from '../shared/typography';
import { useHub } from './hub';
import type { ReactNode } from 'react';
import { StageLabel } from './StageLabel';
export function ClientWorkSummary({ client }: { client: Client }) {
  const { data, select, edit } = useHub();
  const work = data.deals.find((deal) => deal.id === client.primaryDealId);
  const stage = work ? data.stages.find((item) => item.id === work.stageId) ?? null : undefined;
  return (
    <section className="panel client-work-summary">
      <div className="section-heading">
        <div>
          <h2>{uiText("Работа и оплата")}</h2>
          <p>
            {uiText(
              work
                ? `Основная сделка: ${work.title}${work.archived ? ' · Архив' : ''}`
                : 'Выбери основную сделку, чтобы связать статус, даты и оплату',
            )}
          </p>
        </div>
        {work ? (
          <button className="text-button" onClick={() => select({ kind: 'deal', id: work.id })}>
            Открыть сделку
            <ArrowUpRight size={15} />
          </button>
        ) : (
          <button className="text-button" onClick={() => edit({ kind: 'client', id: client.id })}>
            Настроить
            <Pencil size={14} />
          </button>
        )}
      </div>
      <dl className="work-summary-grid">
        <SummaryItem label="Статус работы" value={<StageLabel stage={stage} outcome={work?.outcome} />} />
        <SummaryItem label="Ниша" value={client.niche || 'Не указана'} />
        <SummaryItem label="Старт" value={work?.startDate ? displayDate(work.startDate) : 'Не указан'} />
        <SummaryItem label="Дедлайн" value={work?.dueDate ? displayDate(work.dueDate) : 'Не указан'} />
        <SummaryItem
          label="Завершение"
          value={work?.finishedDate ? displayDate(work.finishedDate) : 'Не указано'}
        />
        <SummaryItem
          label="Бюджет"
          value={work?.amount === null || !work ? 'Не указан' : money(work.amount)}
        />
        <SummaryItem
          label="Аванс"
          value={work?.advance === null || !work ? 'Не указан' : money(work.advance)}
        />
        <SummaryItem
          label="Остаток оплаты"
          value={
            !work || work.amount === null
              ? 'Не рассчитан'
              : money(remainingPayment(work.amount, work.advance, paymentTotal(work.payments)))
          }
        />
      </dl>
    </section>
  );
}
function SummaryItem({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="work-summary-item">
      <dt>{uiText(label)}</dt>
      <dd>{typeof value === 'string' ? uiText(value) : value}</dd>
    </div>
  );
}
