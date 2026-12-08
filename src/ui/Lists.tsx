import { SelectControl } from '../components/ui/select';
import { Segments } from '../components/ui/segments';
import { appApi } from '../platform';
import { useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import {
  ArrowUpRight,
  BriefcaseBusiness,
  ChevronLeft,
  ChevronRight,
  Columns3,
  List,
  Plus,
  Search,
  SlidersHorizontal,
  Building2,
  UserRound,
  GripVertical,
} from 'lucide-react';
import { dealDragType, stageDragType, unassignedStageName } from '../shared/stages';
import { StageLabel } from './StageLabel';
import { StageManager, useStageDrag } from './StageManager';
import { useMediaQuery } from '../motion';
import { ClientSocialLinks } from './ClientSocials';
import { ClientAvatar } from './ClientAvatar';
import { useHub, includes, clientLabel, relatedClientId, visibleDeals } from './hub';
import { displayDate, isVisibleTask, localDate, money, nextTasks, nextTaskStatus, taskGroup } from '../shared/domain';
import { countLabel, uiText } from '../shared/typography';
import { DealCard, Empty, PageTitle, TaskRow } from './primitives';
import { Tag } from './Tag';
import { TaskCalendar } from './TaskCalendar';

export function Clients() {
  const { data, edit, select } = useHub();
  const [query, setQuery] = useState('');
  const [archived, setArchived] = useState(false);
  const clients = data.clients.filter(
    (c) =>
      c.archived === archived &&
      includes([c.name, c.niche, c.contact, c.phone, c.email, ...c.tags, ...c.socials.map((link) => link.value)].join(' '), query),
  );
  return (
    <>
      <PageTitle

        title="Клиенты"
      >
        <button className="primary" onClick={() => edit({ kind: 'client' })}>
          <Plus size={17} />
          Новый клиент
        </button>
      </PageTitle>
      <div className="toolbar">
        <LocalSearch value={query} onChange={setQuery} placeholder="Найти клиента…" />
        <Segments value={archived} label="Статус клиентов">
          <button aria-pressed={!archived} className={!archived ? 'selected' : ''} onClick={() => setArchived(false)}>
            Активные
          </button>
          <button aria-pressed={archived} className={archived ? 'selected' : ''} onClick={() => setArchived(true)}>
            Архив
          </button>
        </Segments>
        <span className="muted">{countLabel(clients.length, ['запись', 'записи', 'записей'])}</span>
      </div>
      <div className="panel table-wrap">
        <table>
          <thead>
            <tr>
              <th>Клиент</th>
              <th>Контакты</th>
              <th>Теги</th>
              <th>Сделки</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {clients.map((client) => (
              <tr key={client.id}>
                <td>
                  <button className="person-cell" onClick={() => select({ kind: 'client', id: client.id })}>
                    <ClientAvatar name={client.name} avatar={client.avatar} />
                    <span>
                      <strong title={client.name}>{client.name}</strong>
                      <small>
                        {client.type === 'company' ? (
                          <>
                            <Building2 size={12} />
                            Компания{client.contact ? ` · ${client.contact}` : ''}
                          </>
                        ) : (
                          <>
                            <UserRound size={12} />
                            Частное лицо
                          </>
                        )}
                      </small>
                    </span>
                  </button>
                </td>
                <td>
                  {client.phone && <div>{client.phone}</div>}
                  {client.email && <small className="muted">{client.email}</small>}
                  <ClientSocialLinks links={client.socials} />
                  {!client.phone && !client.email && !client.socials.length && <span className="muted">—</span>}
                </td>
                <td>
                  <div className="tags">
                    {client.tags.map((tag) => (
                      <Tag key={tag} name={tag} color={client.tagColors[tag]} />
                    ))}
                  </div>
                </td>
                <td>{data.deals.filter((d) => d.clientId === client.id && !d.archived).length}</td>
                <td>
                  <button
                    className="icon-button"
                    aria-label={`Открыть ${client.name}`}
                    onClick={() => select({ kind: 'client', id: client.id })}
                  >
                    <ArrowUpRight size={17} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!clients.length && (
          <Empty
            title={query ? 'Ничего не найдено' : archived ? 'Архив пуст' : 'Первый контакт — начало истории'}
            text={query ? 'Попробуй изменить запрос' : 'Клиенты, их сделки и заметки будут собраны здесь'}
            action={!archived && !query ? 'Добавить клиента' : undefined}
            onAction={() => edit({ kind: 'client' })}
          />
        )}
      </div>
    </>
  );
}
const unassignedFilter = 'unassigned';

export function Deals() {
  const { data, edit, select, execute } = useHub();
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<'board' | 'table'>('board');
  const [archive, setArchive] = useState(false);
  const [client, setClient] = useState('');
  const [selectedStage, setStageFilter] = useState('');
  const stageFilter = selectedStage === unassignedFilter || data.stages.some((stage) => stage.id === selectedStage) ? selectedStage : '';
  const [taskFilter, setTaskFilter] = useState('');
  const [sort, setSort] = useState('next');
  const [dragOver, setDragOver] = useState<string | null>(null);
  const [manage, setManage] = useState(false);
  const visibleIds = new Set(visibleDeals(data).map((d) => d.id));
  const showUnassigned = stageFilter === unassignedFilter || (!stageFilter && data.deals.some(
    (deal) => deal.stageId === null && visibleIds.has(deal.id) !== archive,
  ));
  const displayedStages = data.stages.filter((stage) => !stageFilter || stage.id === stageFilter);
  const columns = showUnassigned ? [null, ...displayedStages] : displayedStages;
  const board = useRef<HTMLDivElement>(null);
  const boardPan = useRef<{ pointerId: number; x: number; offset: number } | null>(null);
  const [boardEdges, setBoardEdges] = useState({ previous: false, next: false });
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  useLayoutEffect(() => {
    const viewport = board.current;
    if (!viewport) return;
    const update = () => {
      const { scrollLeft, scrollWidth, clientWidth } = viewport;
      const previous = scrollLeft > 2;
      const next = scrollLeft + clientWidth < scrollWidth - 2;
      setBoardEdges((edges) => edges.previous === previous && edges.next === next ? edges : { previous, next });
    };

    const observer = new ResizeObserver(update);
    observer.observe(viewport);
    for (const column of viewport.children) observer.observe(column);
    viewport.addEventListener('scroll', update, { passive: true });
    update();
    return () => {
      observer.disconnect();
      viewport.removeEventListener('scroll', update);
    };
  }, [mode, stageFilter, data.stages, showUnassigned]);

  const hasBoardNavigation = boardEdges.previous || boardEdges.next;

  function startBoardPan(event: PointerEvent<HTMLDivElement>) {
    if (!hasBoardNavigation || event.pointerType !== 'mouse' || event.button !== 0) return;
    if (!(event.target instanceof Element) || event.target.closest('button, a, [draggable="true"]')) return;

    const viewport = event.currentTarget;
    event.preventDefault();
    viewport.scrollTo({ left: viewport.scrollLeft, behavior: 'instant' });
    viewport.setPointerCapture(event.pointerId);
    viewport.dataset.panning = '';
    boardPan.current = { pointerId: event.pointerId, x: event.clientX, offset: viewport.scrollLeft };
  }

  function moveBoardPan(event: PointerEvent<HTMLDivElement>) {
    const pan = boardPan.current;
    if (!pan || pan.pointerId !== event.pointerId) return;
    event.currentTarget.scrollLeft = pan.offset + pan.x - event.clientX;
  }

  function endBoardPan(event: PointerEvent<HTMLDivElement>) {
    if (boardPan.current?.pointerId !== event.pointerId) return;
    boardPan.current = null;
    delete event.currentTarget.dataset.panning;
  }

  function scrollBoard(direction: 'previous' | 'next') {
    const viewport = board.current;
    if (!viewport || !boardEdges[direction]) return;
    const positions = Array.from(viewport.children, (column) => (column as HTMLElement).offsetLeft);
    const left = direction === 'next'
      ? positions.find((position) => position > viewport.scrollLeft + 2)
      : positions.findLast((position) => position < viewport.scrollLeft - 2);
    viewport.scrollTo({ left: left ?? viewport.scrollWidth, behavior: reducedMotion ? 'instant' : 'smooth' });
  }

  const stageDrag = useStageDrag('x');
  const canReorder = !archive && !stageFilter;
  const next = nextTasks(data);
  const create = (stageId?: string | null) =>
    edit(data.clients.some((client) => !client.archived) ? { kind: 'deal', stageId } : { kind: 'client', stageId });
  const deals = data.deals
    .filter(
      (d) =>
        (archive ? !visibleIds.has(d.id) : visibleIds.has(d.id)) &&
        (!client || d.clientId === client) &&
        (!stageFilter || (d.stageId ?? unassignedFilter) === stageFilter) &&
        (!taskFilter || archive || (d.outcome === null && nextTaskStatus(next.get(d.id)) === taskFilter)) &&
        includes(`${d.title} ${clientLabel(data, d.clientId)}`, query),
    )
    .sort((a, b) =>
      sort === 'amount'
        ? (b.amount ?? -1) - (a.amount ?? -1)
        : sort === 'due'
          ? (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')
          : sort === 'next'
            ? (next.get(a.id)?.dueDate ?? '9999').localeCompare(next.get(b.id)?.dueDate ?? '9999') ||
                b.updatedAt.localeCompare(a.updatedAt)
            : b.updatedAt.localeCompare(a.updatedAt),
    );
  return (
    <>
      <PageTitle

        title="Сделки"
      >
        <button className="secondary" aria-expanded={manage} aria-controls={manage ? 'deal-stages' : undefined}
          onClick={() => setManage((open) => !open)}>
          <SlidersHorizontal size={16} />
          Этапы
        </button>
        <button className="primary" onClick={() => create()}>
          <Plus size={17} />
          {data.clients.some((client) => !client.archived) ? 'Добавить сделку' : 'Добавить клиента'}
        </button>
      </PageTitle>
      {manage && <StageManager />}
      <div className="toolbar wrap">
        <LocalSearch value={query} onChange={setQuery} placeholder={uiText("Поиск по сделкам…")} />
        <SelectControl aria-label="Фильтр клиентов" value={client} onChange={(e) => setClient(e.target.value)}>
          <option value="">Все клиенты</option>
          {data.clients.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </SelectControl>
        <SelectControl
          aria-label="Фильтр этапов"
          value={stageFilter}
          onChange={(e) => setStageFilter(e.target.value)}
        >
          <option value="">Все этапы</option>
          <option value={unassignedFilter}><StageLabel stage={null} /></option>
          {data.stages.map((s) => (
            <option key={s.id} value={s.id}>
              <StageLabel stage={s} />
            </option>
          ))}
        </SelectControl>
        <SelectControl aria-label="Следующий шаг" value={taskFilter} disabled={archive} onChange={(e) => setTaskFilter(e.target.value)}>
          <option value="">Все задачи</option>
          <option value="missing">{uiText("Без задач")}</option>
          <option value="overdue">Просрочено</option>
          <option value="today">{uiText("На сегодня")}</option>
          <option value="scheduled">Запланировано</option>
        </SelectControl>
        <SelectControl aria-label="Сортировка сделок" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="next">{uiText("По ближайшей задаче")}</option>
          <option value="updated">{uiText("По изменению")}</option>
          <option value="amount">{uiText("По сумме ↓")}</option>
          <option value="due">{uiText("По сроку ↑")}</option>
        </SelectControl>
        <label className="inline-check">
          <input type="checkbox" checked={archive} onChange={(e) => setArchive(e.target.checked)} />
          Архив
        </label>
        <Segments value={mode} label="Вид сделок" className="view-toggle">
          <button
            aria-label="Доска"
            aria-pressed={mode === 'board'}
            className={mode === 'board' ? 'selected' : ''}
            onClick={() => setMode('board')}
          >
            <Columns3 size={17} />
          </button>
          <button
            aria-label="Таблица"
            aria-pressed={mode === 'table'}
            className={mode === 'table' ? 'selected' : ''}
            onClick={() => setMode('table')}
          >
            <List size={17} />
          </button>
        </Segments>
      </div>
      {mode === 'board' ? (columns.length === 0 ? <div className="panel"><Empty
        title="Пока нет этапов" text={uiText('Добавь этап или создай сделку без этапа')}
        action="Добавить этап" onAction={() => edit({ kind: 'stage' })} />
      </div> : (
        <div className="board-frame" data-navigation={hasBoardNavigation || undefined}>
          {hasBoardNavigation && <>
            <button type="button" className="icon-button board-step board-step-previous" aria-label="Предыдущий этап" title="Предыдущий этап"
              aria-controls="deals-board" aria-disabled={!boardEdges.previous} onClick={() => scrollBoard('previous')}>
              <ChevronLeft size={20} />
            </button>
            <button type="button" className="icon-button board-step board-step-next" aria-label="Следующий этап" title="Следующий этап"
              aria-controls="deals-board" aria-disabled={!boardEdges.next} onClick={() => scrollBoard('next')}>
              <ChevronRight size={20} />
            </button>
          </>}
          <div className="board" ref={board} id="deals-board" tabIndex={0} role="region" aria-label="Этапы воронки"
            onPointerDown={startBoardPan} onPointerMove={moveBoardPan} onPointerUp={endBoardPan}
            onPointerCancel={endBoardPan} onLostPointerCapture={endBoardPan}>
            {columns.map((stage) => {
                const stageId = stage?.id ?? null;
                const columnId = stageId ?? unassignedFilter;
                const items = deals.filter((d) => d.stageId === stageId);
                return (
                  <section
                    key={columnId}
                    className={`board-column ${dragOver === columnId ? 'drag-over' : ''}`}
                    data-drop={stageDrag.target?.id === columnId ? stageDrag.target.side : undefined}
                    onDragOver={(e) => {
                      if (canReorder && stageId && e.dataTransfer.types.includes(stageDragType)) return stageDrag.over(e, stageId);
                      if (archive || !e.dataTransfer.types.includes(dealDragType)) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      setDragOver(columnId);
                    }}
                    onDragLeave={(e) => {
                      stageDrag.leave(e);
                      if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) setDragOver(null);
                    }}
                    onDrop={(e) => {
                      if (canReorder && stageId && e.dataTransfer.types.includes(stageDragType)) return stageDrag.drop(e, stageId);
                      e.preventDefault();
                      setDragOver(null);
                      const dealId = e.dataTransfer.getData(dealDragType);
                      if (!archive && dealId)
                        void execute(
                          appApi.moveDeal(dealId, stageId),
                          'Этап сделки изменён',
                        );
                    }}
                  >
                    <div className="column-heading">
                      {canReorder && stage?.kind === 'active' && <span className="stage-grip" draggable
                        title={uiText('Перетащить этап')} onDragStart={(event) => stageDrag.start(event, stage.id)}
                        onDragEnd={stageDrag.end}><GripVertical size={17} /></span>}
                      <h2>{stage ? <button className="stage-label-button" title={uiText(`Изменить этап «${stage.name}»`)}
                        onClick={() => edit({ kind: 'stage', id: stage.id })}><StageLabel stage={stage} /></button>
                        : <StageLabel stage={null} />}</h2>
                      <span className="count">{items.length}</span>
                      {!archive && <button className="icon-button compact stage-add"
                        aria-label={uiText(stage ? `Добавить сделку на этап ${stage.name}` : `Добавить сделку · ${unassignedStageName}`)}
                        onClick={() => create(stageId)}><Plus size={16} /></button>}
                    </div>
                    <div className="column-total">
                      {money(items.reduce((sum, d) => sum + (d.amount ?? 0), 0))}
                    </div>
                    <div className="column-cards">
                      {items.map((deal) => (
                        <DealCard key={deal.id} deal={deal} stage={stage} next={next.get(deal.id)} archived={archive}
                          onDragEnd={() => setDragOver(null)} />
                      ))}
                      {!items.length && <div className="column-empty">Пока нет сделок</div>}
                    </div>
                  </section>
                );
              })}
          </div>
        </div>
      )) : (
        <div className="panel table-wrap">
          <table>
            <thead>
              <tr>
                <th>Сделка</th>
                <th>Клиент</th>
                <th>Сумма</th>
                <th>Этап</th>
                <th>Срок</th>
              </tr>
            </thead>
            <tbody>
              {deals.map((deal) => (
                <tr key={deal.id}>
                  <td>
                    <button className="table-link" onClick={() => select({ kind: 'deal', id: deal.id })}>
                      {deal.title}
                      <ArrowUpRight size={14} />
                    </button>
                  </td>
                  <td>{clientLabel(data, deal.clientId)}</td>
                  <td>{money(deal.amount)}</td>
                  <td>{deal.stageId === null ? <StageLabel stage={null} /> : (
                    <button className="stage-label-button" title={uiText('Изменить метку этапа')}
                      onClick={() => edit({ kind: 'stage', id: deal.stageId! })}>
                      <StageLabel stage={data.stages.find((stage) => stage.id === deal.stageId)} />
                    </button>
                  )}</td>
                  <td>{displayDate(deal.dueDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!deals.length && (
            <Empty
              title="Сделок пока нет"
              text="Создай сделку или измени фильтры"
              action={data.clients.some((client) => !client.archived) ? 'Добавить сделку' : 'Добавить клиента'}
              onAction={() => create()}
            />
          )}
        </div>
      )}
    </>
  );
}
export function Tasks() {
  const { data, edit } = useHub();
  const [view, setView] = useState<'list' | 'calendar'>('list');
  const [selectedDate, setSelectedDate] = useState(() => localDate());
  const [tab, setTab] = useState('all');
  const [query, setQuery] = useState('');
  const today = localDate();
  const tasks = data.tasks
    .filter(
      (t) =>
        isVisibleTask(t, data) &&
        includes(`${t.title} ${t.description}`, query) &&
        (tab === 'all' ||
          (!t.completed &&
            (tab === 'today'
              ? t.dueDate === today
              : tab === 'overdue'
                ? !!t.dueDate && t.dueDate < today
                : !!t.dueDate && t.dueDate > today))),
    )
    .sort(
      (a, b) =>
        Number(a.completed) - Number(b.completed) || (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'),
    );
  const groups = [
    { id: 'personal', title: 'Личные', icon: UserRound, tasks: tasks.filter((task) => taskGroup(task) === 'personal') },
    { id: 'work', title: 'Рабочие', icon: BriefcaseBusiness, tasks: tasks.filter((task) => taskGroup(task) === 'work') },
  ];
  return (
    <>
      <PageTitle

        title="Задачи"
      >
        <button className="primary" onClick={() => edit({ kind: 'task', dueDate: view === 'calendar' ? selectedDate : undefined })}>
          <Plus size={17} />
          Новая задача
        </button>
      </PageTitle>
      <div className="toolbar">
        <Segments value={tab} label="Период задач">
          {[
            ['all', 'Все'],
            ['today', 'Сегодня'],
            ['overdue', 'Просроченные'],
            ['upcoming', 'Предстоящие'],
          ].map(([id, label]) => (
            <button key={id} aria-pressed={tab === id} className={tab === id ? 'selected' : ''} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </Segments>
        <LocalSearch value={query} onChange={setQuery} placeholder="Найти задачу…" />
        <Segments value={view} label="Вид задач" className="task-view">
          <button type="button" aria-pressed={view === 'list'} className={view === 'list' ? 'selected' : ''}
            onClick={() => setView('list')}>Список</button>
          <button type="button" aria-pressed={view === 'calendar'} className={view === 'calendar' ? 'selected' : ''}
            onClick={() => setView('calendar')}>Календарь</button>
        </Segments>
      </div>
      {view === 'calendar' ? (
        <TaskCalendar tasks={tasks} selected={selectedDate} today={today} onSelect={setSelectedDate} />
      ) : <div className="task-columns">
        {groups.map(({ id, title, icon: Icon, tasks: items }) => (
          <section className="panel task-column" key={id} aria-labelledby={`tasks-${id}`}>
            <header className="section-heading">
              <h2 id={`tasks-${id}`}><Icon size={20} aria-hidden="true" /> {title}</h2>
              <span className="task-column-count">{countLabel(items.length, ['задача', 'задачи', 'задач'])}</span>
            </header>
            {items.length ? (
              items.map((task) => <TaskRow key={task.id} task={task} />)
            ) : (
              <p className="task-column-empty">
                {uiText(query.trim() || tab !== 'all'
                  ? 'По выбранным фильтрам задач нет'
                  : id === 'personal' ? 'Пока нет личных задач' : 'Здесь появятся задачи по сделкам и клиентам')}
              </p>
            )}
          </section>
        ))}
      </div>}
    </>
  );
}
export function Notes() {
  const { data, edit } = useHub();
  const [query, setQuery] = useState('');
  const notes = data.notes.filter(
    (note) =>
      !data.clients.find((c) => c.id === relatedClientId(data, note))?.archived &&
      !data.deals.find((d) => d.id === note.dealId)?.archived &&
      includes(`${note.body} ${clientLabel(data, relatedClientId(data, note))}`, query),
  );
  return (
    <>
      <PageTitle

        title="Заметки"
      >
        <button className="primary" onClick={() => edit({ kind: 'note' })}>
          <Plus size={17} />
          Новая заметка
        </button>
      </PageTitle>
      <div className="toolbar">
        <LocalSearch value={query} onChange={setQuery} placeholder={uiText("Поиск в заметках…")} />
        <span className="muted">{countLabel(notes.length, ['заметка', 'заметки', 'заметок'])}</span>
      </div>
      {notes.length ? (
        <div className="notes-grid">
          {notes.map((note) => (
            <button key={note.id} className="note-card" onClick={() => edit({ kind: 'note', id: note.id })}>
              <span className="eyebrow">{clientLabel(data, relatedClientId(data, note))}</span>
              <p>{uiText(note.body)}</p>
              <span className="card-footer">
                {displayDate(note.createdAt)}
                <ArrowUpRight size={16} />
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="panel">
          <Empty
            title="Сохрани важную мысль"
            text="Привяжи заметку к клиенту или сделке, чтобы не потерять контекст"
            action="Добавить заметку"
            onAction={() => edit({ kind: 'note' })}
          />
        </div>
      )}
    </>
  );
}
function LocalSearch({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <label className="local-search">
      <Search size={16} />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
