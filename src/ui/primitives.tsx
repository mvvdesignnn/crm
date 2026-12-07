import { appApi } from '../platform';
import type { ReactNode } from 'react';
import { ArrowUpRight, Plus, SearchX, Check, CalendarClock } from 'lucide-react';
import { useHub, clientLabel, dealLabel } from './hub';
import type { Deal, Stage, Task } from '../shared/types';
import { dealDragType } from '../shared/stages';
import { StageLabel } from './StageLabel';
import { displayDate, localDate, money, nextTaskStatus } from '../shared/domain';
import { uiText } from '../shared/typography';
export function Empty({
  title,
  text,
  action,
  onAction,
}: {
  title: string;
  text: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <SearchX size={23} />
      </div>
      <h3>{uiText(title)}</h3>
      <p>{uiText(text)}</p>
      {action && (
        <button className="secondary" onClick={onAction}>
          <Plus size={15} />
          {action}
        </button>
      )}
    </div>
  );
}
export function PageTitle({
  title,
  description,
  leading,
  children,
}: {
  title: string;
  description?: string;
  leading?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="page-title">
      <div>
        {description && <p>{uiText(description)}</p>}
        <div className="page-title-heading">{leading}<h1>{uiText(title)}</h1></div>
      </div>
      {children && <div className="title-actions">{children}</div>}
    </div>
  );
}
export function DealCard({ deal, stage, next, archived, onDragEnd }: {
  deal: Deal; stage: Stage | null; next?: Task; archived: boolean; onDragEnd: () => void;
}) {
  const { data, select } = useHub();
  const activeStage = deal.outcome === null;
  const status = nextTaskStatus(next);
  const label = status === 'missing' ? 'Без задачи' : status === 'overdue' ? 'Просрочено' :
    status === 'today' ? 'На сегодня' : displayDate(next?.dueDate ?? null);
  return (
    <button
      className="deal-card"
      draggable={!archived}
      onDragStart={(event) => {
        event.dataTransfer.setData(dealDragType, deal.id);
        event.dataTransfer.effectAllowed = 'move';
      }}
      onDragEnd={onDragEnd}
      onClick={() => select({ kind: 'deal', id: deal.id })}
    >
      <span className="deal-card-summary">
        <span className="deal-card-meta">
          <span className="card-client">{uiText(clientLabel(data, deal.clientId))}</span>
          {(stage?.color || (!stage && deal.outcome)) && <StageLabel stage={stage} outcome={deal.outcome} />}
        </span>
        <strong>{uiText(deal.title)}</strong>
      </span>
      <span className="card-amount">{money(deal.amount)}</span>
      <span className="card-footer">
        {activeStage && !archived ? (
          <span className={`next-status ${status}`} title={next?.title ?? label}>
            <CalendarClock size={14} /> <span>{uiText(label)}{next && <> · {uiText(next.title)}</>}</span>
          </span>
        ) : <span>{displayDate(deal.dueDate)}</span>}
        <ArrowUpRight size={15} />
      </span>
    </button>
  );
}
export function TaskRow({ task }: { task: Task }) {
  const { data, execute, edit, select } = useHub();
  const overdue = !task.completed && task.dueDate && task.dueDate < localDate();
  return (
    <div className={`task-row ${task.completed ? 'completed' : ''}`}>
      <button
        className="check"
        aria-label={`${task.completed ? 'Возобновить' : 'Выполнить'}: ${task.title}`}
        aria-pressed={task.completed}
        onClick={() =>
          void execute(
            appApi.saveTask({
              id: task.id,
              title: task.title,
              description: task.description,
              dueDate: task.dueDate,
              completed: !task.completed,
              clientId: task.clientId,
              dealId: task.dealId,
            }),
          )
        }
      >
        <span className="check-box" aria-hidden="true"><Check size={12} strokeWidth={2.2} /></span>
      </button>
      <button className="task-text" title={task.title} onClick={() => edit({ kind: 'task', id: task.id })}>
        <strong>{uiText(task.title)}</strong>
        <span
          title={
            task.dealId
              ? dealLabel(data, task.dealId)
              : task.clientId
                ? clientLabel(data, task.clientId)
                : 'Личная задача'
          }
        >
          {uiText(
            task.dealId
              ? dealLabel(data, task.dealId)
              : task.clientId
                ? clientLabel(data, task.clientId)
                : 'Личная задача',
          )}
        </span>
      </button>
      <span className={`task-date ${overdue ? 'overdue' : ''}`}>
        {overdue && <span>Просрочено</span>}
        <time dateTime={task.dueDate ?? undefined}>{displayDate(task.dueDate)}</time>
      </span>
      {task.dealId && (
        <button className="icon-button task-link" aria-label={`Открыть сделку ${dealLabel(data, task.dealId)}`}
          onClick={() => select({ kind: 'deal', id: task.dealId! })}>
          <ArrowUpRight size={16} />
        </button>
      )}
    </div>
  );
}
