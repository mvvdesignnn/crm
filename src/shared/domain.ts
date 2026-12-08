import type { DealPayment, Snapshot, Task } from './types';
export const paymentTotal = (payments: DealPayment[]) => payments.reduce((total, payment) => total + payment.amount, 0);
export const remainingPayment = (budget: number | null, advance: number | null, supplements = 0): number | null =>
  budget === null ? null : budget - (advance ?? 0) - supplements;
export function localDate(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function isVisibleTask(task: Task, data: Snapshot): boolean {
  const deal = task.dealId ? data.deals.find((d) => d.id === task.dealId) : undefined;
  const clientId = task.clientId ?? deal?.clientId;
  return !deal?.archived && !data.clients.find((c) => c.id === clientId)?.archived;
}
export function taskGroup(task: Task): 'personal' | 'work' {
  return task.dealId || task.clientId ? 'work' : 'personal';
}
export function nextTasks(data: Snapshot) {
  const tasks = new Map<string, Task>();
  for (const task of data.tasks) {
    if (task.completed || !task.dealId) continue;
    const current = tasks.get(task.dealId);
    if (!current || (task.dueDate ?? '9999') < (current.dueDate ?? '9999')) tasks.set(task.dealId, task);
  }
  return tasks;
}

export function nextTaskStatus(task: Task | undefined, today = localDate()) {
  if (!task) return 'missing';
  if (task.dueDate && task.dueDate < today) return 'overdue';
  if (task.dueDate === today) return 'today';
  return 'scheduled';
}
export function metrics(data: Snapshot, now = new Date()) {
  const visible = data.deals.filter(
    (d) => !d.archived && !data.clients.find((c) => c.id === d.clientId)?.archived,
  );
  const active = visible.filter((deal) => deal.outcome === null);
  const month = localDate(now).slice(0, 7);
  const won = visible.filter(
    (d) =>
      d.outcome === 'won' &&
      d.completedAt &&
      localDate(new Date(d.completedAt)).startsWith(month),
  );
  return {
    activeCount: active.length,
    outstandingAmount: active.reduce((sum, deal) => sum + (remainingPayment(deal.amount, deal.advance, paymentTotal(deal.payments)) ?? 0), 0),
    wonAmount: won.reduce((sum, d) => sum + (d.amount ?? 0), 0),
    overdue: data.tasks.filter(
      (t) => isVisibleTask(t, data) && !t.completed && t.dueDate && t.dueDate < localDate(now),
    ).length,
  };
}
export function parseMoney(value: string): number | null {
  if (!value.trim()) return null;
  const normalized = value.replace(/\s/g, '').replace(',', '.');
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(normalized))
    throw new Error('Укажи сумму от 0 до 999 999 999 999,99 ₽. После запятой можно указать до двух знаков');
  const [whole, fraction = ''] = normalized.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}
export const money = (kopecks: number | null) =>
  kopecks === null
    ? 'Без суммы'
    : new Intl.NumberFormat('ru-RU', {
        style: 'currency',
        currency: 'RUB',
        maximumFractionDigits: kopecks % 100 === 0 ? 0 : 2,
      }).format(kopecks / 100);
export const displayDate = (date: string | null) =>
  date
    ? new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' })
        .format(new Date(date.length === 10 ? `${date}T12:00:00` : date))
        .replace(/ /g, '\u00a0')
    : 'Без срока';
