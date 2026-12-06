import { ArrowDownRight, ArrowRight, ArrowUpRight, CalendarCheck, CalendarPlus, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useRef, useState } from 'react';
import type { Swiper as SwiperInstance } from 'swiper';
import { Swiper, SwiperSlide } from 'swiper/react';
import { A11y } from 'swiper/modules';
import 'swiper/css';
import { Button } from '../components/ui/button';
import { useMediaQuery } from '../motion';
import { isVisibleTask, localDate, metrics, money, nextTasks } from '../shared/domain';
import { countLabel, uiText } from '../shared/typography';
import { clientLabel, useHub, visibleDeals } from './hub';
import { PageTitle, TaskRow } from './primitives';

export function Overview() {
  const { data, edit, navigate, select } = useHub();
  const stats = metrics(data);
  const stages = data.stages.filter((stage) => stage.kind === 'active');
  const stageIds = new Set(stages.map((stage) => stage.id));
  const deals = visibleDeals(data).filter((deal) => stageIds.has(deal.stageId));
  const today = localDate();
  const linked = nextTasks(data);
  const missing = deals.filter((deal) => !linked.has(deal.id));
  const tasks = data.tasks.filter((task) => !task.completed && isVisibleTask(task, data))
    .sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'));
  const overdue = tasks.filter((task) => task.dueDate && task.dueDate < today);
  const dueToday = tasks.filter((task) => task.dueDate === today);
  const upcoming = tasks.filter((task) => !task.dueDate || task.dueDate > today);
  const date = new Intl.DateTimeFormat('ru-RU', { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date());
  const funnel = stages.map((stage) => {
    const items = deals.filter((deal) => deal.stageId === stage.id);
    return { ...stage, count: items.length, amount: items.reduce((sum, deal) => sum + (deal.amount ?? 0), 0) };
  });
  const max = Math.max(1, ...funnel.map((stage) => stage.count));

  return (
    <>
      <PageTitle title="Сегодня" description={date.charAt(0).toUpperCase() + date.slice(1)}>
        <Button kind="secondary" onClick={() => edit({ kind: 'task' })}><CalendarPlus size={18} /> Добавить задачу</Button>
        <Button onClick={() => data.clients.some((client) => !client.archived) ? edit({ kind: 'deal' }) : edit({ kind: 'client' })}>
          <Plus size={18} /> {data.clients.some((client) => !client.archived) ? 'Добавить сделку' : 'Добавить клиента'}
        </Button>
      </PageTitle>
      <DailyMetrics items={[
        ['Сумма в работе', money(stats.activeAmount)],
        ['Активные сделки', String(stats.activeCount)],
        ['Завершено за месяц', money(stats.wonAmount)],
      ]} />
      <div className="daily-grid">
        <section className="panel agenda">
          <div className="section-heading">
            <h2>Задачи</h2>
            <button className="text-button" onClick={() => navigate('tasks')}>Все задачи <ArrowUpRight size={16} /></button>
          </div>
          {tasks.length ? (
            ([
              ['Просрочено', overdue], ['На сегодня', dueToday], ['Дальше', upcoming],
            ] as const).map(([label, items]) => items.length > 0 && (
              <div className="agenda-group" key={label}>
                <h3>{uiText(label)} <span className="count">{items.length}</span></h3>
                {items.slice(0, 4).map((task) => <TaskRow key={task.id} task={task} />)}
              </div>
            ))
          ) : (
            <div className="agenda-empty">
              <span className="agenda-icon"><CalendarCheck size={23} /></span>
              <h3>Открытых задач пока нет</h3>
              <p>{uiText('Запиши следующее действие, например звонок или отправку предложения')}</p>
            </div>
          )}
        </section>
        <div className="daily-side">
          <section className="panel funnel-panel">
            <div className="section-heading">
              <h2>Воронка</h2>
              <button className="text-button" onClick={() => navigate('deals')}>Все сделки <ArrowUpRight size={16} /></button>
            </div>
            <ul className="daily-funnel">
              {funnel.map((stage) => (
                <li key={stage.id}>
                  <span>{uiText(stage.name)}</span><strong>{stage.count}</strong>
                  <div className="funnel-track" aria-hidden="true"><div style={{ width: `${100 * stage.count / max}%` }} /></div>
                </li>
              ))}
            </ul>
          </section>
          {missing.length > 0 && <section className="panel attention-panel" data-scroll-enter>
            <div className="section-heading"><h2>Сделки без задач <span className="count">{missing.length}</span></h2></div>
            {missing.slice(0, 3).map((deal) => (
              <button className="attention-row" key={deal.id} onClick={() => select({ kind: 'deal', id: deal.id })}>
                <span><strong>{uiText(deal.title)}</strong><small>{uiText(clientLabel(data, deal.clientId))}</small></span>
                <ArrowRight size={17} />
              </button>
            ))}
            {missing.length > 3 && <button className="text-button" onClick={() => navigate('deals')}>
              {countLabel(missing.length, ['сделка без задачи', 'сделки без задач', 'сделок без задач'])} <ArrowDownRight size={16} />
            </button>}
          </section>}
        </div>
      </div>
    </>
  );
}

function DailyMetrics({ items }: { items: [string, string][] }) {
  const narrow = useMediaQuery('(max-width: 650px)');
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const slider = useRef<SwiperInstance | null>(null);
  const [edges, setEdges] = useState([true, false]);
  function sync(instance: SwiperInstance) {
    setEdges([instance.isBeginning, instance.isEnd]);
  }
  if (!narrow) return <dl className="daily-metrics">
    {items.map(([label, amount]) => <div key={label}><dt>{uiText(label)}</dt><dd>{amount}</dd></div>)}
  </dl>;
  return (
    <section className="metrics-swipe" aria-label="Сводка сделок" data-lenis-prevent>
      <div className="metrics-heading">
        <h2>Сводка сделок</h2>
        <div>
          <Button kind="plain" className="icon-button" disabled={edges[0]} aria-label="Предыдущий показатель"
            onClick={() => slider.current?.slidePrev()}><ChevronLeft size={18} /></Button>
          <Button kind="plain" className="icon-button" disabled={edges[1]} aria-label="Следующий показатель"
            onClick={() => slider.current?.slideNext()}><ChevronRight size={18} /></Button>
        </div>
      </div>
      <Swiper modules={[A11y]} speed={reduced ? 0 : 360} slidesPerView={1.18} spaceBetween={12}
        onSwiper={(instance) => { slider.current = instance; sync(instance); }}
        onSlideChange={sync} onReachBeginning={sync} onReachEnd={sync}
        onResize={(instance) => requestAnimationFrame(() => { if (!instance.destroyed) sync(instance); })}>
        {items.map(([label, amount]) => (
          <SwiperSlide key={label}>
            <dl className="daily-metrics"><div><dt>{uiText(label)}</dt><dd>{amount}</dd></div></dl>
          </SwiperSlide>
        ))}
      </Swiper>
    </section>
  );
}
