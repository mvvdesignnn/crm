import { localDate, nextTasks } from './domain';
import type { Deal, Snapshot, Stage } from './types';

export type DateRange = { startKey: string; endKey: string };
export type Period = 7 | 30 | 90 | 'all' | DateRange;
export type DealOutcome = { deal: Deal; stage: Stage; date: string | null };
const sum = (deals: Deal[]) => deals.reduce((total, deal) => total + (deal.amount ?? 0), 0);

export function outcomeMetrics(results: DealOutcome[]) {
  const completed = results.filter(({ stage }) => stage.kind === 'won').map(({ deal }) => deal);
  return { won: completed.length, lost: results.length - completed.length, wonAmount: sum(completed) };
}

export function periodRange(period: Period, now = new Date()): DateRange {
  if (typeof period === 'object') return period;
  const start = new Date(now);
  if (period !== 'all') start.setDate(start.getDate() - period + 1);
  return { startKey: localDate(start), endKey: localDate(now) };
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
    if (deal.stageId === null) return [];
    const stage = stages.get(deal.stageId);
    if (!stage || stage.kind === 'active') return [];
    const date = stage.kind === 'won' ? deal.finishedDate : deal.lostDate;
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
  const dated: { day: number; result: DealOutcome }[] = [];
  const undated: DealOutcome[] = [];
  for (const result of results) {
    if (result.date) dated.push({ day: dayNumber(result.date), result });
    else undated.push(result);
  }
  const first = range ? dayNumber(range.startKey) : dated.at(-1)?.day;
  const last = range ? dayNumber(range.endKey) : dated[0]?.day;
  const start = first ?? 0;
  const days = first !== undefined && last !== undefined ? last - first + 1 : 0;
  const width = Math.max(1, Math.ceil(days / 5));
  const buckets = Array.from({ length: Math.ceil(days / width) }, (_, index) => {
    const from = start + index * width;
    return { start: dateKey(from), end: dateKey(Math.min(start + days - 1, from + width - 1)), results: [] as DealOutcome[] };
  });
  for (const { day, result } of dated) {
    const index = Math.floor((day - start) / width);
    buckets[index]?.results.push(result);
  }
  return undated.length ? [...buckets, { start: '', end: '', results: undated }] : buckets;
}
