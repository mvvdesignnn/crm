import { describe, expect, it } from 'vitest';
import { localDate, nextTasks } from '../src/shared/domain';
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
    raw.version = 2;
    expect(() => parseWorkspace(JSON.stringify(raw))).toThrow('версию');
  });
});
