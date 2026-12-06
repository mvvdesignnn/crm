import { z } from 'zod';
import { localDate } from './domain';
import { defaultStageColor, stageColors } from './stages';
import { socialOptions, socialPlatforms, socialUrl } from './social';
import { avatarDataPattern, maxAvatarLength } from './avatar';
import type { AppApi, ClientInput, DealInput, NoteInput, Snapshot, Stage, StageInput, TaskInput } from './types';

const idSchema = z.string().uuid();
const text = (max: number) => z.string().max(max);
const name = text(240).refine((value) => value.trim().length > 0, 'Введи название');
const optionalId = idSchema.nullable();
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (v) => !Number.isNaN(Date.parse(v)) && new Date(`${v}T12:00:00Z`).toISOString().slice(0, 10) === v,
    'Некорректная дата',
  )
  .nullable();
const moneySchema = z.number().int().min(0).max(99999999999999).nullable();
const avatar = z.string().max(maxAvatarLength).regex(avatarDataPattern, 'Проверь формат аватарки').nullable();
const socials = z.array(z.object({ platform: z.enum(socialPlatforms), value: text(2048) })).max(4)
  .superRefine((links, context) => {
    if (new Set(links.map((link) => link.platform)).size !== links.length)
      context.addIssue({ code: 'custom', message: 'Укажи по одному контакту для каждой соцсети' });
    for (const link of links) if (!socialUrl(link.platform, link.value))
      context.addIssue({ code: 'custom', message: `Проверь контакт ${socialOptions[link.platform].label}` });
  });
const clientSchema = z
  .object({
    id: idSchema.optional(),
    name,
    type: z.enum(['person', 'company']),
    contact: text(240),
    phone: text(100),
    email: z.union([z.literal(''), z.email()]),
    socials: socials.optional(),
    avatar: avatar.optional(),
    tags: z.array(text(60).min(1)).max(30),
    niche: text(240).optional(),
    tagColors: z.record(text(60).min(1), z.string().regex(/^#[0-9a-f]{6}$/i)).optional(),
    work: z
      .object({
        dealId: optionalId,
        stageId: idSchema,
        startDate: day,
        dueDate: day,
        finishedDate: day,
        budget: moneySchema,
        advance: moneySchema,
      })
      .strict()
      .nullable()
      .optional(),
  })
  .strict();
const dealSchema = z
  .object({
    id: idSchema.optional(),
    clientId: idSchema,
    title: name,
    amount: moneySchema,
    stageId: idSchema,
    dueDate: day,
    startDate: day.optional(),
    finishedDate: day.optional(),
    advance: moneySchema.optional(),
  })
  .strict();
const taskSchema = z
  .object({
    id: idSchema.optional(),
    title: name,
    description: text(10000),
    dueDate: day,
    completed: z.boolean(),
    clientId: optionalId,
    dealId: optionalId,
  })
  .strict();
const noteSchema = z
  .object({
    id: idSchema.optional(),
    body: text(50000).refine((value) => value.trim().length > 0, 'Введи текст заметки'),
    clientId: optionalId,
    dealId: optionalId,
  })
  .strict();

const dates = {
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
};
const stageColor = z.enum(stageColors).nullable();
const stageSchema = z.object({
  id: idSchema,
  name,
  kind: z.enum(['active', 'won', 'lost']),
  position: z.number().int().nonnegative(),
  color: stageColor.optional(),
}).transform(({ color, ...stage }) => ({
  ...stage, color: color === undefined ? defaultStageColor(stage.kind) : color,
}));
const dataSchema = z.object({
  stages: z.array(stageSchema),
  clients: z.array(clientSchema.omit({ work: true }).extend({
    ...dates, id: idSchema, niche: text(240), socials: socials.default([]), avatar: avatar.default(null),
    primaryDealId: optionalId, archived: z.boolean(),
    tagColors: z.record(z.string(), z.string().regex(/^#[0-9a-f]{6}$/i)),
  })),
  deals: z.array(dealSchema.extend({
    ...dates, id: idSchema, completedAt: z.iso.datetime().nullable(), startDate: day,
    finishedDate: day, lostDate: day.default(null), advance: moneySchema, archived: z.boolean(),
  })),
  tasks: z.array(taskSchema.extend({ ...dates, id: idSchema })),
  notes: z.array(noteSchema.extend({ ...dates, id: idSchema })),
  activities: z.array(z.object({
    id: idSchema, dealId: idSchema, body: text(700), createdAt: dates.createdAt,
  })),
});
const backupSchema = z.object({ format: z.literal('hod-crm'), version: z.union([z.literal(1), z.literal(2)]), data: dataSchema });
export const maxBackupBytes = 32 * 1024 * 1024;
const uuid = () => globalThis.crypto.randomUUID();
const now = () => new Date().toISOString();
const atDay = (date: string) => new Date(`${date}T12:00:00`).toISOString();

export function newWorkspace(): Snapshot {
  const stages = ['Обращение', 'Обсуждение', 'Предложение', 'В работе', 'Завершено', 'Отказ'];
  return {
    clients: [], deals: [], tasks: [], notes: [], activities: [],
    stages: stages.map((name, position) => {
      const kind = position === 4 ? 'won' : position === 5 ? 'lost' : 'active';
      return { id: uuid(), name, position, kind, color: defaultStageColor(kind) };
    }),
  };
}

export function serializeWorkspace(data: Snapshot) {
  const raw = JSON.stringify({ format: 'hod-crm', version: 2, data });
  if (new TextEncoder().encode(raw).length > maxBackupBytes)
    throw new Error('Размер базы превышает 32 МБ');
  return raw;
}

export function parseWorkspace(raw: string): Snapshot {
  if (new TextEncoder().encode(raw).length > maxBackupBytes)
    throw new Error('Размер копии превышает 32 МБ');
  let data: Snapshot;
  try {
    data = backupSchema.parse(JSON.parse(raw)).data;
  } catch {
    throw new Error('Не удалось прочитать данные CRM. Проверь файл и версию копии');
  }
  const clients = new Map(data.clients.map((client) => [client.id, client]));
  const deals = new Map(data.deals.map((deal) => [deal.id, deal]));
  const stages = new Map(data.stages.map((stage) => [stage.id, stage]));
  const badLink = (item: { clientId: string | null; dealId: string | null }) =>
    (item.clientId && !clients.has(item.clientId)) ||
    (item.dealId && (!deals.has(item.dealId) || (item.clientId && deals.get(item.dealId)?.clientId !== item.clientId)));
  if (Object.values(data).some((rows) => new Set(rows.map((row) => row.id)).size !== rows.length) ||
      !data.stages.some((stage) => stage.kind === 'active') ||
      data.stages.filter((stage) => stage.kind === 'won').length !== 1 ||
      data.stages.filter((stage) => stage.kind === 'lost').length !== 1 ||
      data.clients.some((client) => client.primaryDealId && deals.get(client.primaryDealId)?.clientId !== client.id) ||
      data.deals.some((deal) => {
        const stage = stages.get(deal.stageId);
        return !clients.has(deal.clientId) || !stage ||
          (stage.kind === 'won' ? !deal.finishedDate || !deal.completedAt : !!deal.finishedDate || !!deal.completedAt) ||
          (stage.kind !== 'lost' && deal.lostDate !== null) ||
          (deal.advance ?? 0) > (deal.amount ?? 0) ||
          !!(deal.startDate && [deal.dueDate, deal.finishedDate].some((date) => date && date < deal.startDate!));
      }) ||
      data.tasks.some(badLink) ||
      data.notes.some((note) => (!note.clientId && !note.dealId) || badLink(note)) ||
      data.activities.some((activity) => !deals.has(activity.dealId)))
    throw new Error('В копии нарушены связи между записями или данные сделки');
  data.stages.sort((a, b) => a.position - b.position);
  return data;
}

function find<T extends { id: string }>(rows: T[], id: string) {
  const record = rows.find((row) => row.id === id);
  if (!record) throw new Error('Запись не найдена. Обнови экран и повтори действие');
  return record;
}

function put<T extends { id: string }>(rows: T[], record: T) {
  const index = rows.findIndex((row) => row.id === record.id);
  if (index < 0) rows.unshift(record);
  else rows[index] = record;
}

function checkLinks(data: Snapshot, clientId: string | null, dealId: string | null) {
  const client = clientId ? find(data.clients, clientId) : null;
  const deal = dealId ? find(data.deals, dealId) : null;
  if (deal && client && deal.clientId !== client.id) throw new Error('Сделка принадлежит другому клиенту');
}

function addActivity(data: Snapshot, dealId: string, body: string) {
  data.activities.unshift({ id: uuid(), dealId, body, createdAt: now() });
}

function saveDeal(data: Snapshot, raw: DealInput) {
  const input = dealSchema.parse(raw);
  const client = find(data.clients, input.clientId);
  if (client.archived) throw new Error('Сначала верни клиента из архива');
  const stage = find(data.stages, input.stageId);
  const old = input.id ? find(data.deals, input.id) : null;
  if (old && old.clientId !== client.id && data.clients.some((record) => record.primaryDealId === old.id))
    throw new Error('Сначала выбери другую основную сделку в карточке первоначального клиента');
  const startDate = input.startDate === undefined ? old?.startDate ?? null : input.startDate;
  const advance = input.advance === undefined ? old?.advance ?? null : input.advance;
  if ((advance ?? 0) > (input.amount ?? 0))
    throw new Error(input.amount === null ? 'Укажи бюджет, чтобы записать аванс' : 'Аванс не может превышать бюджет');
  if (startDate && input.dueDate && input.dueDate < startDate)
    throw new Error('Дедлайн не может быть раньше даты старта');
  if (stage.kind !== 'won' && input.finishedDate)
    throw new Error('Дата завершения доступна на итоговом этапе «Завершено»');
  const finishedDate = stage.kind === 'won'
    ? (input.finishedDate === undefined ? old?.finishedDate : input.finishedDate) ?? localDate()
    : null;
  if (startDate && finishedDate && finishedDate < startDate)
    throw new Error('Завершение не может быть раньше даты старта');
  const id = old?.id ?? uuid();
  const timestamp = now();
  put(data.deals, {
    id, clientId: client.id, title: input.title, amount: input.amount, stageId: stage.id,
    dueDate: input.dueDate, startDate, advance, finishedDate,
    lostDate: stage.kind === 'lost' ? (old?.stageId === stage.id ? old.lostDate : localDate()) : null,
    completedAt: finishedDate ? (old && old.finishedDate === finishedDate ? old.completedAt : atDay(finishedDate)) : null,
    archived: old?.archived ?? false, createdAt: old?.createdAt ?? timestamp, updatedAt: timestamp,
  });
  if (old && old.clientId !== client.id) {
    for (const item of [...data.tasks, ...data.notes]) {
      if (item.dealId === id && item.clientId) item.clientId = client.id;
    }
  }
  if (!old) addActivity(data, id, `Создана сделка · ${stage.name}`);
  else if (old.stageId !== stage.id)
    addActivity(data, id, `${find(data.stages, old.stageId).name} → ${stage.name}`);
  return id;
}

function saveClient(data: Snapshot, raw: ClientInput) {
  const { work, ...input } = clientSchema.parse(raw);
  const old = input.id ? find(data.clients, input.id) : null;
  const id = old?.id ?? uuid();
  const timestamp = now();
  const tags = [...new Set(input.tags.map((tag) => tag.trim()).filter(Boolean))];
  const client = {
    ...input, id, tags, contact: input.type === 'company' ? input.contact : '',
    niche: input.niche ?? old?.niche ?? '', primaryDealId: work === null ? null : old?.primaryDealId ?? null,
    socials: input.socials ?? old?.socials ?? [],
    avatar: input.avatar === undefined ? old?.avatar ?? null : input.avatar,
    tagColors: Object.fromEntries(Object.entries(input.tagColors ?? old?.tagColors ?? {}).filter(([tag]) => tags.includes(tag))),
    createdAt: old?.createdAt ?? timestamp, updatedAt: timestamp, archived: old?.archived ?? false,
  };
  put(data.clients, client);
  if (work) {
    const linked = work.dealId ? find(data.deals, work.dealId) : null;
    if (linked && (linked.clientId !== id || linked.archived))
      throw new Error('Выбери активную сделку этого клиента');
    client.primaryDealId = saveDeal(data, {
      id: linked?.id, clientId: id, title: linked && linked.title !== old?.name ? linked.title : input.name,
      stageId: work.stageId, startDate: work.startDate, dueDate: work.dueDate,
      finishedDate: work.finishedDate, amount: work.budget, advance: work.advance,
    });
  }
  return id;
}

function saveTask(data: Snapshot, raw: TaskInput) {
  const input = taskSchema.parse(raw);
  checkLinks(data, input.clientId, input.dealId);
  const old = input.id ? find(data.tasks, input.id) : null;
  const timestamp = now();
  const id = old?.id ?? uuid();
  put(data.tasks, { ...input, id, createdAt: old?.createdAt ?? timestamp, updatedAt: timestamp });
  if (input.completed && !old?.completed && input.dealId)
    addActivity(data, input.dealId, `Задача выполнена · ${input.title}`);
  return id;
}

function saveNote(data: Snapshot, raw: NoteInput) {
  const input = noteSchema.parse(raw);
  if (!input.clientId && !input.dealId) throw new Error('Привяжи заметку к клиенту или сделке');
  checkLinks(data, input.clientId, input.dealId);
  const old = input.id ? find(data.notes, input.id) : null;
  const timestamp = now();
  const id = old?.id ?? uuid();
  put(data.notes, { ...input, id, createdAt: old?.createdAt ?? timestamp, updatedAt: timestamp });
  return id;
}

function arrange(data: Snapshot, active: Stage[]) {
  const closed = data.stages.filter((stage) => stage.kind !== 'active');
  data.stages = [...active, ...closed].map((stage, position) => ({ ...stage, position }));
}

function saveStage(data: Snapshot, raw: StageInput) {
  const input = z.object({ id: idSchema.optional(), name, color: stageColor.optional() }).strict().parse(raw);
  if (input.id) {
    const stage = find(data.stages, input.id);
    stage.name = input.name;
    if (input.color !== undefined) stage.color = input.color;
    return stage.id;
  }
  const id = uuid();
  arrange(data, [...data.stages.filter((stage) => stage.kind === 'active'), { id, name: input.name, kind: 'active', position: 0, color: input.color ?? null }]);
  return id;
}

function reorderStages(data: Snapshot, raw: string[]) {
  const ids = z.array(idSchema).parse(raw);
  const active = data.stages.filter((stage) => stage.kind === 'active');
  if (ids.length !== active.length || new Set(ids).size !== ids.length || active.some((stage) => !ids.includes(stage.id)))
    throw new Error('Состав этапов изменился. Обнови экран');
  arrange(data, ids.map((id) => find(active, id)));
}

function deleteStage(data: Snapshot, id: string, replacement: string | null) {
  const stage = find(data.stages, id);
  const remaining = data.stages.filter((candidate) => candidate.kind === 'active' && candidate.id !== id);
  if (stage.kind !== 'active' || !remaining.length) throw new Error('Нужен хотя бы один рабочий этап и два итоговых');
  if (replacement === id) throw new Error('Выбери другой этап');
  const target = replacement ? find(data.stages, replacement) : null;
  const affected = data.deals.filter((deal) => deal.stageId === id);
  if (affected.length && !target) throw new Error('Выбери этап для переноса сделок, включая архивные');
  if (target) {
    const today = localDate();
    for (const deal of affected) {
      if (target.kind === 'won' && deal.startDate && deal.startDate > today)
        throw new Error('Дата старта в будущем. Выбери рабочий этап для переноса');
      deal.stageId = target.id;
      deal.finishedDate = target.kind === 'won' ? today : null;
      deal.lostDate = target.kind === 'lost' ? today : null;
      deal.completedAt = deal.finishedDate ? atDay(deal.finishedDate) : null;
      deal.updatedAt = now();
      addActivity(data, deal.id, `${stage.name} → ${target.name} · этап удалён`);
    }
  }
  arrange(data, remaining);
}

type Writer = <T>(change: (data: Snapshot) => T) => Promise<T>;

export function workspaceCommands(write: Writer) {
  const run = <Args extends unknown[], T>(command: (data: Snapshot, ...args: Args) => T) =>
    (...args: Args) => write((data) => command(data, ...args));
  const archive = (record: { archived: boolean; updatedAt: string }, value: boolean) => {
    record.archived = z.boolean().parse(value);
    record.updatedAt = now();
  };
  return {
    saveClient: run(saveClient),
    saveDeal: run(saveDeal),
    saveTask: run(saveTask),
    saveNote: run(saveNote),
    saveStage: run(saveStage),
    reorderStages: run(reorderStages),
    deleteStage: run(deleteStage),
    archiveClient: run((data, id: string, archived: boolean) => archive(find(data.clients, id), archived)),
    archiveDeal: run((data, id: string, archived: boolean) => archive(find(data.deals, id), archived)),
    deleteTask: run((data, id: string) => {
      find(data.tasks, id);
      data.tasks = data.tasks.filter((task) => task.id !== id);
    }),
    deleteNote: run((data, id: string) => {
      find(data.notes, id);
      data.notes = data.notes.filter((note) => note.id !== id);
    }),
    moveDeal: run((data, id: string, stageId: string) => {
      const { archived, title, amount, clientId, dueDate, stageId: current } = find(data.deals, id);
      if (archived) throw new Error('Сначала верни сделку из архива');
      if (current !== stageId) saveDeal(data, { id, title, amount, clientId, dueDate, stageId });
    }),
  } satisfies Partial<Record<keyof AppApi, unknown>>;
}
