import { SelectControl } from '../components/ui/select';
import { appApi } from '../platform';
import {
  ArrowLeft,
  Archive,
  ArchiveRestore,
  ArrowUpRight,
  Pencil,
  Plus,
  Mail,
  Phone,
  UserRound,
} from 'lucide-react';
import { useHub, clientLabel, relatedClientId } from './hub';
import { displayDate, money, paymentTotal, remainingPayment } from '../shared/domain';
import { stageKindLabels } from '../shared/stages';
import { uiText } from '../shared/typography';
import { Empty, PageTitle, TaskRow } from './primitives';
import { ClientWorkSummary } from './ClientWorkSummary';
import { Tag } from './Tag';
import { StageLabel } from './StageLabel';
import { ClientSocialLinks } from './ClientSocials';
import { ClientAvatar } from './ClientAvatar';
import { DealPayments } from './DealPayments';
export function Detail() {
  const { data, selection, select, edit, execute, navigate } = useHub();
  if (!selection) return null;
  const isClient = selection.kind === 'client';
  const client = isClient ? data.clients.find((c) => c.id === selection.id) : undefined;
  const deal = !isClient ? data.deals.find((d) => d.id === selection.id) : undefined;
  if (!client && !deal)
    return (
      <Empty
        title={uiText("Запись не найдена")}
        text="Возможно, данные были восстановлены из другой копии"
        action={uiText("Вернуться к сводке")}
        onAction={() => navigate('overview')}
      />
    );
  const id = selection.id;
  const record = client ?? deal!;
  const relatedDeals = data.deals.filter((d) => d.clientId === id);
  const tasks = data.tasks.filter((t) => (isClient ? relatedClientId(data, t) === id : t.dealId === id));
  const notes = data.notes.filter((n) => (isClient ? relatedClientId(data, n) === id : n.dealId === id));
  const archived = record.archived;
  const linkedArchived = deal && data.clients.find((c) => c.id === deal.clientId)?.archived;
  const supplements = deal ? paymentTotal(deal.payments) : 0;
  const links = { clientId: client?.id ?? deal?.clientId, dealId: deal?.id };
  return (
    <>
      <button className="back-link" onClick={() => select(null)}>
        <ArrowLeft size={15} />
        {uiText("Назад к списку")}
      </button>
      <PageTitle

        title={client?.name ?? deal!.title}
        leading={client && <ClientAvatar name={client.name} avatar={client.avatar} large />}
        description={
          client
            ? client.type === 'company'
              ? 'Компания'
              : 'Частное лицо'
            : clientLabel(data, deal!.clientId)
        }
      >
        <button className="secondary" onClick={() => edit({ kind: isClient ? 'client' : 'deal', id })}>
          <Pencil size={15} />
          Редактировать
        </button>
        <button
          className="secondary"
          onClick={() => {
            if (
              !archived &&
              !confirm(
                'Переместить запись в архив? Связанные данные сохранятся и будут скрыты из обычных списков',
              )
            )
              return;
            void execute(
              isClient
                ? appApi.archiveClient(id, !archived)
                : appApi.archiveDeal(id, !archived),
              archived ? 'Запись восстановлена' : 'Запись в архиве',
            );
          }}
        >
          {archived ? <ArchiveRestore size={16} /> : <Archive size={16} />}
          {archived ? 'Восстановить' : 'В архив'}
        </button>
      </PageTitle>
      {(archived || linkedArchived) && (
        <div className="notice">
          {linkedArchived
            ? 'Клиент находится в архиве. Сначала восстанови его карточку'
            : 'Запись находится в архиве. Связанные данные сохранены'}
        </div>
      )}
      {client && <ClientWorkSummary client={client} />}
      <div className="detail-grid">
        <div className="detail-main">
          {deal && <DealPayments deal={deal} readOnly={archived || !!linkedArchived} />}
          {client && (
            <section className="panel">
              <div className="section-heading">
                <h2>
                  Сделки клиента<span className="count">{relatedDeals.length}</span>
                </h2>
                <button
                  className="text-button"
                  disabled={archived}
                  onClick={() => edit({ kind: 'deal', clientId: id })}
                >
                  <Plus size={15} />
                  Добавить
                </button>
              </div>
              {relatedDeals.length ? (
                relatedDeals.map((d) => (
                  <button
                    className="recent-deal"
                    key={d.id}
                    onClick={() => select({ kind: 'deal', id: d.id })}
                  >
                    <span>
                      <strong>
                        {uiText(d.title)}
                        {d.archived ? ' · Архив' : ''}
                      </strong>
                      <small>
                        <StageLabel stage={data.stages.find((s) => s.id === d.stageId) ?? null} outcome={d.outcome} />
                        {d.id === client.primaryDealId ? ' · Основная' : ''}
                      </small>
                    </span>
                    <span>
                      {money(d.amount)}
                      <ArrowUpRight size={14} />
                    </span>
                  </button>
                ))
              ) : (
                <Empty title={uiText("Пока без сделок")} text="Первую договорённость можно добавить прямо отсюда" />
              )}
            </section>
          )}
          <section className="panel">
            <div className="section-heading">
              <h2>
                Задачи<span className="count">{tasks.length}</span>
              </h2>
              <button className="text-button" onClick={() => edit({ kind: 'task', ...links })}>
                <Plus size={15} />
                Добавить
              </button>
            </div>
            {tasks.length ? (
              tasks.map((t) => <TaskRow key={t.id} task={t} />)
            ) : (
              <Empty
                title={uiText("Задачи ещё не записан")}
                text="Добавь задачу, чтобы вернуться к ней вовремя"
              />
            )}
          </section>
          <section className="panel">
            <div className="section-heading">
              <h2>
                Заметки<span className="count">{notes.length}</span>
              </h2>
              <button className="text-button" onClick={() => edit({ kind: 'note', ...links })}>
                <Plus size={15} />
                Добавить
              </button>
            </div>
            {notes.length ? (
              notes.map((note) => (
                <button
                  className="detail-note"
                  key={note.id}
                  onClick={() => edit({ kind: 'note', id: note.id })}
                >
                  <p>{uiText(note.body)}</p>
                  <small>
                    {displayDate(note.createdAt)}
                    {note.updatedAt !== note.createdAt ? ' · Изменено' : ''}
                    <Pencil size={13} />
                  </small>
                </button>
              ))
            ) : (
              <Empty title="Здесь будет контекст" text="Сохрани договорённости и важные детали общения" />
            )}
          </section>
        </div>
        <aside className="detail-side">
          <section className="panel info-panel">
            <h2>{client ? 'Контактные данные' : 'О сделке'}</h2>
            {client ? (
              <>
                <Info label="Телефон" value={client.phone || 'Не указан'} icon={<Phone size={14} />} />
                <Info label="Почта" value={client.email || 'Не указана'} icon={<Mail size={14} />} />
                {client.socials.length > 0 && <div className="social-contact-block">
                  <span>{uiText('Соцсети и мессенджеры')}</span>
                  <ClientSocialLinks links={client.socials} details />
                </div>}
                {client.type === 'company' && (
                  <Info
                    label="Контактное лицо"
                    value={client.contact || 'Не указано'}
                    icon={<UserRound size={14} />}
                  />
                )}
                <div className="tags">
                  {client.tags.map((tag) => (
                    <Tag key={tag} name={tag} color={client.tagColors[tag]} />
                  ))}
                </div>
              </>
            ) : (
              <>
                <Info label="Бюджет" value={money(deal!.amount)} />
                <Info label="Аванс" value={deal!.advance === null ? 'Не указан' : money(deal!.advance)} />
                {supplements > 0 && <Info label="Доплаты" value={money(supplements)} />}
                <Info
                  label="Остаток оплаты"
                  value={
                    deal!.amount === null
                      ? 'Не рассчитан'
                      : money(remainingPayment(deal!.amount, deal!.advance, supplements))
                  }
                />
                <label className="field">
                  <span>Этап</span>
                  <SelectControl
                    aria-label="Этап сделки"
                    disabled={!!archived || !!linkedArchived}
                    value={deal!.stageId ?? ''}
                    onChange={(e) =>
                      void execute(appApi.moveDeal(id, e.target.value || null), 'Этап сделки изменён')
                    }
                  >
                    <option value=""><StageLabel stage={null} /></option>
                    {data.stages.map((s) => (
                      <option key={s.id} value={s.id}>
                        <StageLabel stage={s} />
                      </option>
                    ))}
                  </SelectControl>
                </label>
                {deal!.stageId === null && deal!.outcome && <Info label="Результат" value={stageKindLabels[deal!.outcome]} />}
                <Info label="Старт" value={deal!.startDate ? displayDate(deal!.startDate) : 'Не указан'} />
                <Info label="Дедлайн" value={displayDate(deal!.dueDate)} />
                <Info
                  label="Завершена"
                  value={deal!.finishedDate ? displayDate(deal!.finishedDate) : 'Не указано'}
                />
                <button className="panel-link" onClick={() => select({ kind: 'client', id: deal!.clientId })}>
                  Карточка клиента
                  <ArrowUpRight size={15} />
                </button>
              </>
            )}
            <Info label="Создано" value={displayDate(record.createdAt)} />
          </section>
          {deal && (
            <section className="panel info-panel">
              <h2>История сделки</h2>
              <div className="timeline">
                {data.activities
                  .filter((a) => a.dealId === id)
                  .map((a) => (
                    <div className="timeline-item" key={a.id}>
                      <span />
                      <p>
                        {a.body}
                        <small>{displayDate(a.createdAt)}</small>
                      </p>
                    </div>
                  ))}
              </div>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
function Info({ label, value, icon }: { label: string; value: string; icon?: React.ReactNode }) {
  return (
    <div className="info">
      <span>
        {icon}
        {label}
      </span>
      <strong>{value}</strong>
    </div>
  );
}
