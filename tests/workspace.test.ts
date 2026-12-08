import { describe, expect, it } from 'vitest';
import { localDate, metrics, nextTasks } from '../src/shared/domain';
import { crmAnalytics, outcomeBuckets, periodBuckets, taskAnalytics } from '../src/shared/analytics';
import { isSocialUrl, socialUrl } from '../src/shared/social';
import { reorderStageIds } from '../src/shared/stages';
import { newWorkspace, parseWorkspace, serializeWorkspace, workspaceCommands } from '../src/shared/workspace';

function fixture() {
  let data = newWorkspace();
  const commands = workspaceCommands(async (modify) => {
    const draft = structuredClone(data);
    const result = modify(draft);
    data = draft;
    return result;
  });
  const client = {
    name: 'Студия  Линия', contact: '', type: 'company' as const, email: '', phone: '', tags: [],
    work: { dealId: null, stageId: data.stages[0].id, startDate: null, dueDate: null, finishedDate: null, budget: 1200000, advance: 250000 },
  };
  return { get data() { return data; }, commands, client };
}

describe('CRM workspace', () => {
  it('creates a client and primary deal in one operation and preserves text', async () => {
    const model = fixture();
    const id = await model.commands.saveClient(model.client);
    const data = parseWorkspace(serializeWorkspace(model.data));
    expect(data.clients[0]).toMatchObject({ id, name: 'Студия  Линия', primaryDealId: data.deals[0].id });
    expect(data.deals[0]).toMatchObject({ clientId: id, advance: 250000 });
    expect(data.activities).toHaveLength(1);
  });

  it('leaves the workspace intact when a primary deal cannot be saved', async () => {
    const model = fixture();
    await expect(model.commands.saveClient({ ...model.client, work: { ...model.client.work, advance: 1200001 } })).rejects.toThrow('Аванс');
    expect(model.data.clients).toEqual([]);
    expect(model.data.deals).toEqual([]);
  });

  it('updates the next action after completion and records a stage transition', async () => {
    const model = fixture();
    const clientId = await model.commands.saveClient(model.client);
    const dealId = model.data.deals[0].id;
    const task = { title: 'Отправить смету', description: '', clientId, dealId, dueDate: localDate(), completed: false };
    const taskId = await model.commands.saveTask(task);
    expect(nextTasks(model.data).get(dealId)?.id).toBe(taskId);
    await model.commands.saveTask({ ...task, id: taskId, completed: true });
    expect(nextTasks(model.data).has(dealId)).toBe(false);
    await model.commands.moveDeal(dealId, model.data.stages.find((stage) => stage.kind === 'won')!.id);
    expect(parseWorkspace(serializeWorkspace(model.data)).deals[0].finishedDate).toBe(localDate());
    expect(model.data.activities).toHaveLength(3);
  });

  it('rejects broken references and a backup with a newer version', async () => {
    const model = fixture();
    await model.commands.saveClient(model.client);
    const raw = JSON.parse(serializeWorkspace(model.data));
    raw.data.clients = [];
    expect(() => parseWorkspace(JSON.stringify(raw))).toThrow('связи');
    raw.version = 6;
    expect(() => parseWorkspace(JSON.stringify(raw))).toThrow('версию');
  });

  it('uses completion dates, keeps them on edit and includes legacy completions only for all time', async () => {
    const model = fixture();
    const clientId = await model.commands.saveClient(model.client);
    const task = { title: 'Проверить хостинг', description: '', clientId, dealId: null, dueDate: '2000-01-01', completed: true };
    const taskId = await model.commands.saveTask(task);
    const completedAt = model.data.tasks[0].completedAt!;
    expect(completedAt).toBeTruthy();
    const completionDay = localDate(new Date(completedAt));
    const range = { startKey: completionDay, endKey: completionDay };
    await model.commands.saveTask({ ...task, id: taskId, title: 'Уточнить статус хостинга' });
    expect(model.data.tasks[0].completedAt).toBe(completedAt);
    await model.commands.saveTask({ ...task, title: 'Подписать документы', clientId: null, completed: false });
    await model.commands.saveTask({ ...task, title: 'Связаться с клиентом', dueDate: '2099-12-31', completed: false });
    const data = parseWorkspace(serializeWorkspace(model.data));
    expect(taskAnalytics(data, range).groups.work.completed).toBe(1);
    expect(taskAnalytics(data, 'all').groups).toEqual({
      personal: { completed: 0, open: 0, overdue: 1 },
      work: { completed: 1, open: 1, overdue: 0 },
    });
    const legacy = JSON.parse(serializeWorkspace(model.data));
    legacy.version = 4;
    delete legacy.data.tasks.find((item: { id: string }) => item.id === taskId).completedAt;
    const migrated = parseWorkspace(JSON.stringify(legacy));
    expect(taskAnalytics(migrated, range)).toMatchObject({ groups: { work: { completed: 0 } }, undatedCompletions: 1 });
    const allTasks = taskAnalytics(migrated, 'all');
    expect(allTasks.groups.work.completed).toBe(1);
    const chart = periodBuckets(allTasks.results);
    expect(chart[0]).toMatchObject({ start: '2000-01-01', results: [{ group: 'personal', status: 'overdue' }] });
    expect(chart.at(-2)).toMatchObject({ end: '2099-12-31', results: [{ group: 'work', status: 'open' }] });
    expect(chart.at(-1)).toMatchObject({ start: '', end: '', results: [{ group: 'work', status: 'completed' }] });
    await model.commands.saveTask({ ...task, id: taskId, completed: false });
    expect(model.data.tasks.find(({ id }) => id === taskId)?.completedAt).toBeNull();
    expect(taskAnalytics(model.data, range).groups.work.completed).toBe(0);
  });

  it('reads legacy copies and keeps stage settings and contacts in new copies', async () => {
    const model = fixture();
    const clientId = await model.commands.saveClient({ ...model.client, tags: ['Дизайн', 'Лендинг', 'Серый'] });
    const legacy = JSON.parse(serializeWorkspace(model.data));
    legacy.version = 1;
    for (const stage of legacy.data.stages) delete stage.color;
    for (const deal of legacy.data.deals) {
      delete deal.lostDate;
      delete deal.outcome;
      delete deal.payments;
    }
    delete legacy.data.clients[0].avatar;
    delete legacy.data.clients[0].socials;
    expect(parseWorkspace(JSON.stringify(legacy)).clients[0]).toMatchObject({ avatar: null, socials: [] });
    legacy.version = 2;
    legacy.data.clients[0].tagColors = { Дизайн: '#007bff', Лендинг: '#00ff00', Серый: '#a0a0a0' };
    const migrated = parseWorkspace(JSON.stringify(legacy));
    expect(migrated.deals[0].stageId).toBe(model.client.work.stageId);
    expect(migrated.clients[0].tagColors).toEqual({ Дизайн: 'blue', Лендинг: 'green' });
    const stageId = await model.commands.saveStage({ name: 'Пауза', color: 'yellow' });
    const order = model.data.stages.filter((stage) => stage.kind === 'active').map((stage) => stage.id);
    await model.commands.reorderStages(reorderStageIds(order, stageId, order[0], 'before'));
    await model.commands.saveClient({
      ...model.client, id: clientId, work: undefined,
      tags: ['Дизайн'], tagColors: { Дизайн: 'violet' },
      avatar: 'data:image/png;base64,AAAA',
      socials: [{ platform: 'telegram', value: '@form_studio' }],
    });
    const updated = parseWorkspace(serializeWorkspace(model.data));
    expect(updated.stages[0]).toMatchObject({ name: 'Пауза', color: 'yellow' });
    expect(updated.clients[0].socials).toEqual([{ platform: 'telegram', value: '@form_studio' }]);
    expect(updated.clients[0].avatar).toBe('data:image/png;base64,AAAA');
    expect(updated.clients[0].tagColors).toEqual({ Дизайн: 'violet' });
  });

  it('deletes working stages without deleting or closing their deals', async () => {
    const model = fixture();
    const clientId = await model.commands.saveClient(model.client);
    const dealId = model.data.deals[0].id;
    const stageId = model.client.work.stageId;
    const archivedId = await model.commands.saveDeal({ clientId, title: 'Архивная сделка', amount: 300, dueDate: null, stageId });
    await model.commands.archiveDeal(archivedId, true);
    const taskId = await model.commands.saveTask({ title: 'Связаться', description: '', clientId, dealId, dueDate: null, completed: false });
    for (const stage of model.data.stages.filter(({ kind }) => kind === 'active')) await model.commands.deleteStage(stage.id);

    const saved = parseWorkspace(serializeWorkspace(model.data));
    expect(saved.stages.map(({ kind }) => kind)).toEqual(['won', 'lost']);
    expect(saved.clients[0].primaryDealId).toBe(dealId);
    expect(saved.deals.find(({ id }) => id === dealId)).toMatchObject({ stageId: null, finishedDate: null, lostDate: null, amount: 1200000 });
    expect(saved.deals.find(({ id }) => id === archivedId)).toMatchObject({ stageId: null, archived: true });
    expect(nextTasks(saved).get(dealId)?.id).toBe(taskId);
    expect(metrics(saved)).toMatchObject({ activeCount: 1, outstandingAmount: 950000 });
    expect(crmAnalytics(saved, 'all').results).toEqual([]);
    expect(saved.activities.find((event) => event.dealId === dealId)?.body).toContain('Обращение → Без этапа');

    const nextStage = await model.commands.saveStage({ name: 'Новый этап' });
    await model.commands.moveDeal(dealId, nextStage);
    expect(model.data.deals.find(({ id }) => id === dealId)?.stageId).toBe(nextStage);
  });

  it('counts only outstanding payments on open deals', async () => {
    const model = fixture();
    const clientId = await model.commands.saveClient({ ...model.client, work: { ...model.client.work, budget: 7000000, advance: 7000000 } });
    expect(metrics(model.data)).toMatchObject({ activeCount: 1, outstandingAmount: 0 });
    const stageId = model.data.stages[0].id;
    await model.commands.saveDeal({ clientId, title: 'Частичная оплата', stageId, amount: 3000000, advance: 1000000, dueDate: null });
    const unpaid = await model.commands.saveDeal({ clientId, title: 'Без аванса', stageId, amount: 500000, dueDate: null });
    expect(metrics(model.data)).toMatchObject({ activeCount: 3, outstandingAmount: 2500000 });
    await model.commands.moveDeal(unpaid, model.data.stages.find(({ kind }) => kind === 'won')!.id);
    expect(metrics(model.data)).toMatchObject({ activeCount: 2, outstandingAmount: 2000000, wonAmount: 500000 });
  });

  it('counts multiple dated supplements with the advance and recalculates on edits or deletion', async () => {
    const model = fixture();
    const clientId = await model.commands.saveClient({ ...model.client, work: { ...model.client.work, budget: 7000000, advance: 4000000 } });
    const dealId = model.data.deals[0].id;
    await model.commands.saveDealPayment(dealId, { amount: 1000000, date: '2026-12-01' });
    expect(metrics(model.data)).toMatchObject({ activeCount: 1, outstandingAmount: 2000000 });
    await expect(model.commands.saveDealPayment(dealId, { amount: 2000001, date: '2026-12-02' })).rejects.toThrow('остаток');
    await model.commands.saveDealPayment(dealId, { amount: 2000000, date: '2026-12-02' });
    expect(metrics(model.data)).toMatchObject({ activeCount: 1, outstandingAmount: 0 });
    const [last, first] = parseWorkspace(serializeWorkspace(model.data)).deals[0].payments;
    expect(first).toMatchObject({ amount: 1000000, date: '2026-12-01' });
    await expect(model.commands.saveClient({ ...model.client, id: clientId,
      work: { ...model.client.work, dealId, budget: 6999999, advance: 4000000 } })).rejects.toThrow('доплаты');
    await model.commands.saveDealPayment(dealId, { ...last, amount: 1500000 });
    expect(metrics(model.data).outstandingAmount).toBe(500000);
    await model.commands.deleteDealPayment(dealId, first.id);
    expect(metrics(model.data).outstandingAmount).toBe(1500000);
  });

  it('keeps completed and rejected results after deleting every stage', async () => {
    const model = fixture();
    const clientId = await model.commands.saveClient(model.client);
    const dealId = model.data.deals[0].id;
    const won = model.data.stages.find(({ kind }) => kind === 'won')!;
    const lost = model.data.stages.find(({ kind }) => kind === 'lost')!;
    await model.commands.moveDeal(dealId, won.id);
    const rejectionId = await model.commands.saveDeal({ clientId, title: 'Отказ', stageId: lost.id, amount: 300, dueDate: null });
    const older = JSON.parse(serializeWorkspace(model.data));
    older.version = 3;
    for (const deal of older.data.deals) { delete deal.outcome; delete deal.payments; }
    expect(crmAnalytics(parseWorkspace(JSON.stringify(older)), 'all')).toMatchObject({ won: 1, lost: 1 });

    for (const stage of model.data.stages) await model.commands.deleteStage(stage.id);
    const saved = parseWorkspace(serializeWorkspace(model.data));
    expect(saved.stages).toEqual([]);
    expect(saved.deals.find(({ id }) => id === dealId)).toMatchObject({ stageId: null, outcome: 'won', finishedDate: localDate() });
    expect(saved.deals.find(({ id }) => id === rejectionId)).toMatchObject({ stageId: null, outcome: 'lost', lostDate: localDate() });
    expect(crmAnalytics(saved, 'all')).toMatchObject({ won: 1, lost: 1, wonAmount: 1200000 });
    expect(metrics(saved)).toMatchObject({ activeCount: 0, outstandingAmount: 0 });

    const next = await model.commands.saveStage({ name: 'Успешно', kind: 'won' });
    await model.commands.moveDeal(dealId, next);
    expect(model.data.deals.find(({ id }) => id === dealId)).toMatchObject({ stageId: next, outcome: 'won' });
  });

  it('counts outcomes by result date and retains archived results in analytics', async () => {
    const model = fixture();
    const clientId = await model.commands.saveClient(model.client);
    const id = model.data.deals[0].id;
    const won = model.data.stages.find((stage) => stage.kind === 'won')!;
    const lost = model.data.stages.find((stage) => stage.kind === 'lost')!;
    await model.commands.moveDeal(id, won.id);
    const rejection = await model.commands.saveDeal({
      title: 'Отказ', clientId, stageId: lost.id, amount: 10, dueDate: null,
    });
    await model.commands.archiveDeal(id, true);
    const recent = crmAnalytics(model.data, 7);
    expect(recent).toMatchObject({ won: 1, lost: 1, winRate: 50, wonAmount: 1200000 });
    const buckets = outcomeBuckets(recent.results, recent.range);
    expect(buckets[0].start).toBe(recent.range.startKey);
    expect(buckets.at(-1)).toMatchObject({ end: recent.range.endKey, results: recent.results });
    model.data.deals.find((deal) => deal.id === rejection)!.lostDate = null;
    expect(crmAnalytics(model.data, 7)).toMatchObject({ lost: 0, undated: 1 });
    const all = crmAnalytics(model.data, 'all');
    expect(all).toMatchObject({ lost: 1, undated: 1, winRate: 50 });
    expect(outcomeBuckets(all.results).at(-1)).toMatchObject({ start: '', end: '', results: [all.results.at(-1)] });

    model.data.deals.find((deal) => deal.id === id)!.finishedDate = '2024-02-29';
    model.data.deals.find((deal) => deal.id === rejection)!.lostDate = '2024-03-02';
    const custom = crmAnalytics(model.data, { startKey: '2024-02-29', endKey: '2024-03-02' });
    expect(custom).toMatchObject({ won: 1, lost: 1, wonAmount: 1200000 });
    expect(outcomeBuckets(custom.results, custom.range).map(({ results }) => results.length)).toEqual([1, 0, 1]);
    const singleDay = crmAnalytics(model.data, { startKey: '2024-02-29', endKey: '2024-02-29' });
    expect(singleDay).toMatchObject({ won: 1, lost: 0, wonAmount: 1200000 });
    expect(outcomeBuckets(singleDay.results, singleDay.range)).toHaveLength(1);
  });

  it('only opens official HTTPS contact links', () => {
    expect(socialUrl('telegram', '@form_studio')).toBe('https://t.me/form_studio');
    expect(socialUrl('whatsapp', '+7 900 000-00-00')).toBe('https://wa.me/79000000000');
    expect(socialUrl('max', 'max.ru/u/example')).toBe('https://max.ru/u/example');
    expect(isSocialUrl('https://vk.com/studio')).toBe(true);
    expect(isSocialUrl('https://t.me.fake.test/form_studio')).toBe(false);
    expect(socialUrl('telegram', 'https://t.me@fake.test/form_studio')).toBeNull();
  });
});
