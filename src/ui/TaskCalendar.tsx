import { useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import { BriefcaseBusiness, Check, ChevronLeft, ChevronRight, UserRound } from 'lucide-react';
import { localDate, taskGroup } from '../shared/domain';
import { countLabel, uiText } from '../shared/typography';
import type { Task } from '../shared/types';
import { TaskRow } from './primitives';

const monthFormat = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' });
const dayFormat = new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
const fullDate = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'full' });
const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const dayOffsets = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
const calendarGroups = [
  { id: 'personal', label: 'Личные', icon: UserRound },
  { id: 'work', label: 'Рабочие', icon: BriefcaseBusiness },
] as const;
const dateFromKey = (key: string) => new Date(`${key}T12:00:00`);
const keyFromDate = (date: Date) => localDate(date).padStart(10, '0');
const weekdayIndex = (date: Date) => (date.getDay() + 6) % 7;
const capitalize = (value: string) => value[0].toLocaleUpperCase('ru') + value.slice(1);
const taskCount = (count: number) => countLabel(count, ['задача', 'задачи', 'задач']);

function moveDate(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function monthDays(date: Date) {
  const first = new Date(date);
  first.setDate(1);
  const next = new Date(first);
  next.setMonth(next.getMonth() + 1);
  const offset = weekdayIndex(first);
  const cellCount = Math.ceil((offset + moveDate(next, -1).getDate()) / 7) * 7;
  return Array.from({ length: cellCount }, (_, index) => moveDate(first, index - offset));
}

function moveMonth(date: Date, months: number) {
  const next = new Date(date);
  next.setMonth(next.getMonth() + months, 1);
  const end = new Date(next);
  end.setMonth(end.getMonth() + 1, 0);
  next.setDate(Math.min(date.getDate(), end.getDate()));
  return next;
}

export function TaskCalendar({ tasks, selected, today, onSelect }: {
  tasks: Task[];
  selected: string;
  today: string;
  onSelect: (date: string) => void;
}) {
  const selectedDate = dateFromKey(selected);
  const month = capitalize(monthFormat.format(selectedDate));
  const selectedButton = useRef<HTMLButtonElement>(null);
  const focusSelected = useRef(false);
  const tasksByDate = new Map<string, Task[]>();
  for (const task of tasks) {
    if (!task.dueDate) continue;
    const items = tasksByDate.get(task.dueDate);
    if (items) items.push(task);
    else tasksByDate.set(task.dueDate, [task]);
  }
  const activeTasks = tasksByDate.get(selected) ?? [];
  useLayoutEffect(() => {
    if (!focusSelected.current) return;
    focusSelected.current = false;
    selectedButton.current?.focus();
  }, [selected]);

  function choose(date: Date, focus = false) {
    if (date.getFullYear() < 1 || date.getFullYear() > 9999) return;
    const key = keyFromDate(date);
    if (key === selected) return;
    focusSelected.current = focus;
    onSelect(key);
  }

  function handleDayKey(event: KeyboardEvent<HTMLButtonElement>, date: Date) {
    const offset = dayOffsets[event.key as keyof typeof dayOffsets];
    let target: Date;
    if (offset !== undefined) target = moveDate(date, offset);
    else if (event.key === 'Home') target = moveDate(date, -weekdayIndex(date));
    else if (event.key === 'End') target = moveDate(date, 6 - weekdayIndex(date));
    else if (event.key === 'PageUp') target = moveMonth(date, -1);
    else if (event.key === 'PageDown') target = moveMonth(date, 1);
    else return;
    event.preventDefault();
    choose(target, true);
  }

  return (
    <div className="task-calendar-layout">
      <section className="panel task-calendar" aria-labelledby="task-calendar-month">
        <header className="task-calendar-header">
          <h2 id="task-calendar-month" aria-live="polite">{month}</h2>
          <div className="task-calendar-nav">
            <button type="button" className="secondary" aria-label="Перейти к сегодняшней дате"
              onClick={() => choose(dateFromKey(today))}>Сегодня</button>
            <button type="button" className="icon-button" aria-label="Предыдущий месяц"
              onClick={() => choose(moveMonth(selectedDate, -1))}><ChevronLeft size={18} /></button>
            <button type="button" className="icon-button" aria-label="Следующий месяц"
              onClick={() => choose(moveMonth(selectedDate, 1))}><ChevronRight size={18} /></button>
          </div>
        </header>
        <div className="task-calendar-weekdays" aria-hidden="true">
          {weekdays.map((day) => <span key={day}>{day}</span>)}
        </div>
        <div className="task-calendar-days" role="group" aria-label="Дни месяца">
          {monthDays(selectedDate).map((date) => {
            const key = keyFromDate(date);
            const isSelected = key === selected;
            const items = tasksByDate.get(key) ?? [];
            const overdue = key < today && items.some((task) => !task.completed);
            const outside = date.getMonth() !== selectedDate.getMonth();
            if (date.getFullYear() < 1 || date.getFullYear() > 9999)
              return <span key={date.getTime()} className="calendar-day" data-outside aria-hidden="true" />;
            return (
              <button type="button" key={key} className="calendar-day" data-outside={outside || undefined}
                data-overdue={overdue || undefined} aria-current={key === today ? 'date' : undefined}
                aria-pressed={isSelected} aria-label={`${fullDate.format(date)}, ${items.length ? taskCount(items.length) : 'без задач'}`}
                tabIndex={isSelected ? 0 : -1} ref={isSelected ? selectedButton : undefined}
                onClick={() => choose(date)} onKeyDown={(event) => handleDayKey(event, date)}>
                <span className="calendar-day-top" aria-hidden="true">
                  <span className="calendar-day-number">{date.getDate()}</span>
                  {items.length > 0 && <span className="calendar-day-count">{items.length > 99 ? '99+' : items.length}</span>}
                </span>
                <span className="calendar-day-previews" aria-hidden="true">
                  {items.slice(0, 2).map((task) => (
                    <span className="calendar-task-preview" data-completed={task.completed || undefined} key={task.id}>
                      {task.completed && <Check size={12} />}
                      <span>{uiText(task.title)}</span>
                    </span>
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </section>
      <section className="panel task-calendar-agenda" aria-labelledby="task-calendar-selected">
        <div className="section-heading">
          <div>
            <h2 id="task-calendar-selected" aria-live="polite">{capitalize(dayFormat.format(selectedDate))}</h2>
            <p>{activeTasks.length ? taskCount(activeTasks.length) : 'На этот день задач нет'}</p>
          </div>
        </div>
        {calendarGroups.map(({ id, label, icon: Icon }) => {
          const items = activeTasks.filter((task) => taskGroup(task) === id);
          if (!items.length) return null;
          return (
            <div className="task-calendar-agenda-group" key={id}>
              <h3><Icon size={16} aria-hidden="true" /> {label}</h3>
              {items.map((task) => <TaskRow key={task.id} task={task} showDate={false} />)}
            </div>
          );
        })}
      </section>
    </div>
  );
}
