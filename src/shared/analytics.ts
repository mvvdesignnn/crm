import { isVisibleTask, localDate, nextTasks, taskGroup } from './domain';
import type { Deal, Snapshot, Stage, Task } from './types';

export type DateRange = { startKey: string; endKey: string };
export type Period = 7 | 30 | 90 | 'all' | DateRange;
export type DealOutcome = { deal: Deal; stage: Stage | null; date: string | null };
export type TaskStatus = 'completed' | 'open' | 'overdue';
export type TaskResult = { task: Task; group: ReturnType<typeof taskGroup>; status: TaskStatus; date: string | null };
const sum = (deals: Deal[]) => deals.reduce((total, deal) => total + (deal.amount ?? 0), 0);

export function outcomeMetrics(results: DealOutcome[]) {
  const completed = results.filter(({ deal }) => deal.outcome === 'won').map(({ deal }) => deal);
  return { won: completed.length, lost: results.length - completed.length, wonAmount: sum(completed) };
}

export function periodRange(period: Period, now = new Date()): DateRange {
  if (typeof period === 'object') return period;
  const start = new Date(now);
  if (period !== 'all') start.setDate(start.getDate() - period + 1);
  return { startKey: localDate(start), endKey: localDate(now) };
}

export function taskAnalytics(data: Snapshot, period: Period, now = new Date()) {
  const range = periodRange(period, now);
  const today = localDate(now);
  const inPeriod = (date: string | null) =>
    period === 'all' || (date !== null && date >= range.startKey && date <= range.endKey);
  const counts = () => ({ completed: 0, open: 0, overdue: 0 });
  const groups = { personal: counts(), work: counts() };
  const results: TaskResult[] = [];
  let undatedCompletions = 0;
  for (const task of data.tasks) {
    if (!task.completed && !isVisibleTask(task, data)) continue;
    const date = task.completed
      ? task.completedAt && localDate(new Date(task.completedAt))
      : task.dueDate;
    if (task.completed && !date) undatedCompletions++;
    if (!inPeriod(date)) continue;
    const status = task.completed ? 'completed' : date && date < today ? 'overdue' : 'open';
    const group = taskGroup(task);
    groups[group][status]++;
    results.push({ task, group, status, date });
  }
  return { groups, undatedCompletions, results };
}

export function crmAnalytics(data: Snapshot, period: Period, now = new Date()) {
  const stages = new Map(data.stages.map((stage) => [stage.id, stage]));
  const archivedClients = new Set(data.clients.filter((client) => client.archived).map((client) => client.id));
  const next = nextTasks(data);
  const range = periodRange(period, now);
  const visible = data.deals.filter((deal) => !deal.archived && !archivedClients.has(deal.clientId));
  const funnel = data.stages.filter((stage) => stage.kind === 'active').map((stage) => {
    const deals = visible.filter((deal) => deal.stageId === stage.id);
    return { stage, deals, count: deals.length, amount: sum(deals), noTask: deals.filter((deal) => !next.has(deal.id)).length };
  });
  let undated = 0;
  const results = data.deals.flatMap((deal) => {
    if (deal.outcome === null) return [];
    const stage = stages.get(deal.stageId ?? '') ?? null;
    const date = deal.outcome === 'won' ? deal.finishedDate : deal.lostDate;
    if (!date) undated++;
    if (period !== 'all' && (!date || date < range.startKey || date > range.endKey)) return [];
    return [{ deal, stage, date }];
  }).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || b.deal.updatedAt.localeCompare(a.deal.updatedAt));
  const metrics = outcomeMetrics(results);
  return {
    funnel, results, ...metrics, undated,
    winRate: results.length ? Math.round(100 * metrics.won / results.length) : null,
    range,
  };
}

const millisecondsPerDay = 86_400_000;
const dateKey = (day: number) => new Date(day * millisecondsPerDay).toISOString().slice(0, 10);
const dayNumber = (date: string) => Date.parse(date) / millisecondsPerDay;

export function outcomeBuckets(results: DealOutcome[], range?: DateRange) {
  return periodBuckets(results, range);
}

export function periodBuckets<T extends { date: string | null }>(results: T[], range?: DateRange) {
  const dated: { day: number; result: T }[] = [];
  const undated: T[] = [];
  let earliest = Infinity;
  let latest = -Infinity;
  for (const result of results) {
    if (!result.date) {
      undated.push(result);
      continue;
    }
    const day = dayNumber(result.date);
    earliest = Math.min(earliest, day);
    latest = Math.max(latest, day);
    dated.push({ day, result });
  }
  const start = range ? dayNumber(range.startKey) : earliest;
  const end = range ? dayNumber(range.endKey) : latest;
  const days = Number.isFinite(start) && Number.isFinite(end) ? end - start + 1 : 0;
  const width = Math.max(1, Math.ceil(days / 5));
  const buckets = Array.from({ length: Math.ceil(days / width) }, (_, index) => {
    const from = start + index * width;
    return { start: dateKey(from), end: dateKey(Math.min(end, from + width - 1)), results: [] as T[] };
  });
  for (const { day, result } of dated) {
    const index = Math.floor((day - start) / width);
    buckets[index]?.results.push(result);
  }
  return undated.length ? [...buckets, { start: '', end: '', results: undated }] : buckets;
}
