import { localDate, nextTasks } from './domain';
import type { Deal, Snapshot } from './types';

export type Period = 7 | 30 | 90 | 'all';
const sum = (deals: Deal[]) => deals.reduce((total, deal) => total + (deal.amount ?? 0), 0);

export function crmAnalytics(data: Snapshot, period: Period, now = new Date()) {
  const stages = new Map(data.stages.map((stage) => [stage.id, stage]));
  const archivedClients = new Set(data.clients.filter((client) => client.archived).map((client) => client.id));
  const next = nextTasks(data);
  const nowKey = localDate(now);
  const start = new Date(now);
  if (period !== 'all') start.setDate(start.getDate() - period + 1);
  const startKey = localDate(start);
  const visible = data.deals.filter((deal) => !deal.archived && !archivedClients.has(deal.clientId));
  const funnel = data.stages.filter((stage) => stage.kind === 'active').map((stage) => {
    const deals = visible.filter((deal) => deal.stageId === stage.id);
    return { stage, deals, count: deals.length, amount: sum(deals), noTask: deals.filter((deal) => !next.has(deal.id)).length };
  });
  let undated = 0;
  const results = data.deals.flatMap((deal) => {
    const stage = stages.get(deal.stageId);
    if (!stage || stage.kind === 'active') return [];
    const date = stage.kind === 'won' ? deal.finishedDate : deal.lostDate;
    if (!date) undated++;
    if (period !== 'all' && (!date || date < startKey || date > nowKey)) return [];
    return [{ deal, stage, date }];
  }).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || b.deal.updatedAt.localeCompare(a.deal.updatedAt));
  const won = results.filter(({ stage }) => stage.kind === 'won');
  const lost = results.length - won.length;
  return {
    funnel, results, won: won.length, lost, undated,
    wonAmount: sum(won.map(({ deal }) => deal)),
    winRate: results.length ? Math.round(100 * won.length / results.length) : null,
    startKey, nowKey,
  };
}
