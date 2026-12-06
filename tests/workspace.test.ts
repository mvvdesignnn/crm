import { describe, expect, it } from 'vitest';
import { localDate, nextTasks } from '../src/shared/domain';
import { crmAnalytics, outcomeBuckets } from '../src/shared/analytics';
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
    raw.version = 3;
    expect(() => parseWorkspace(JSON.stringify(raw))).toThrow('версию');
  });

  it('loads version 1 without added fields and keeps stage settings and contacts in version 2', async () => {
    const model = fixture();
    const clientId = await model.commands.saveClient(model.client);
    const legacy = JSON.parse(serializeWorkspace(model.data));
    legacy.version = 1;
    for (const stage of legacy.data.stages) delete stage.color;
    for (const deal of legacy.data.deals) delete deal.lostDate;
    delete legacy.data.clients[0].avatar;
    delete legacy.data.clients[0].socials;
    expect(parseWorkspace(JSON.stringify(legacy)).clients[0]).toMatchObject({ avatar: null, socials: [] });
    const stageId = await model.commands.saveStage({ name: 'Пауза', color: 'yellow' });
    const order = model.data.stages.filter((stage) => stage.kind === 'active').map((stage) => stage.id);
    await model.commands.reorderStages(reorderStageIds(order, stageId, order[0], 'before'));
    await model.commands.saveClient({
      ...model.client, id: clientId, work: undefined,
      avatar: 'data:image/png;base64,AAAA',
      socials: [{ platform: 'telegram', value: '@form_studio' }],
    });
    const updated = parseWorkspace(serializeWorkspace(model.data));
    expect(updated.stages[0]).toMatchObject({ name: 'Пауза', color: 'yellow' });
    expect(updated.clients[0].socials).toEqual([{ platform: 'telegram', value: '@form_studio' }]);
    expect(updated.clients[0].avatar).toBe('data:image/png;base64,AAAA');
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
