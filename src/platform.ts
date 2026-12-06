import { ZodError } from 'zod';
import { version } from '../package.json';
import { textScales } from './shared/types';
import { localDate } from './shared/domain';
import type { AppApi, Result, Snapshot, TextScale } from './shared/types';
import { maxBackupBytes, newWorkspace, parseWorkspace, serializeWorkspace, workspaceCommands } from './shared/workspace';

const isDesktop = !!window.appApi;
const storeName = 'workspace';
const workspaceKey = 'current';
let database: Promise<IDBDatabase> | undefined;

function openDatabase() {
  return database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('hod-crm', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onerror = () => reject(new Error('Не удалось открыть хранилище браузера'));
    request.onblocked = () => reject(new Error('Закрой другие вкладки CRM и обнови страницу'));
    request.onsuccess = () => {
      request.result.onversionchange = () => {
        request.result.close();
        database = undefined;
      };
      resolve(request.result);
    };
  }).catch((error: unknown) => {
    database = undefined;
    throw error;
  });
}

async function transaction<T>(change: (raw: string | undefined, store: IDBObjectStore) => T) {
  const db = await openDatabase();
  return new Promise<T>((resolve, reject) => {
    const operation = db.transaction(storeName, 'readwrite');
    let result: T;
    let error: unknown;
    const store = operation.objectStore(storeName);
    const request = store.get(workspaceKey);
    operation.oncomplete = () => resolve(result);
    operation.onabort = () => reject(error ?? new Error('Не удалось сохранить данные в браузере'));
    request.onsuccess = () => {
      try { result = change(request.result, store); }
      catch (cause) { error = cause; operation.abort(); }
    };
  });
}

function browserWorkspace<T>(read: (data: Snapshot) => T, update = false) {
  return transaction((raw, store) => {
    const workspace = raw === undefined ? newWorkspace() : parseWorkspace(raw);
    const value = read(workspace);
    if (update || raw === undefined) store.put(serializeWorkspace(workspace), workspaceKey);
    return value;
  });
}

const safe = <Args extends unknown[], T>(task: (...args: Args) => T | Promise<T>) =>
  async (...args: Args): Promise<Result<T>> => {
    try { return { ok: true, value: await task(...args) }; }
    catch (error) {
      const message = error instanceof ZodError ? error.issues[0]?.message : error instanceof Error ? error.message : null;
      return { ok: false, error: message ?? 'Не удалось выполнить действие' };
    }
  };

function filePicker() {
  return new Promise<File | null>((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.addEventListener('change', () => resolve(input.files?.[0] ?? null), { once: true });
    input.addEventListener('cancel', () => resolve(null), { once: true });
    input.click();
  });
}

function download(raw: string, name: string) {
  const url = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const browserSettings = () => ({
  textScale: textScales.find((scale) => String(scale) === localStorage.getItem('hod-crm.text-scale')) ?? 100,
  dataDirectory: 'Хранилище этого браузера',
  backups: [],
  version,
  backupWarning: null,
});

function withCommands(write: Parameters<typeof workspaceCommands>[0]) {
  const commands = workspaceCommands(write);
  return Object.fromEntries(
    Object.entries(commands).map(([name, command]) => [name, safe(command as (...args: unknown[]) => Promise<unknown>)]),
  ) as Pick<AppApi, keyof typeof commands>;
}

const browser: AppApi = {
  ...withCommands((change) => browserWorkspace(change, true)),
  snapshot: safe(() => browserWorkspace((data) => data)),
  settings: safe(browserSettings),
  setTextScale: safe((scale) => localStorage.setItem('hod-crm.text-scale', String(scale))),
  exportBackup: safe(async () => {
    const raw = await browserWorkspace(serializeWorkspace);
    download(raw, `HodCRM-${localDate()}.json`);
    return true;
  }),
  restoreBackup: safe(async () => {
    const file = await filePicker();
    if (!file) return false;
    if (file.size > maxBackupBytes) throw new Error('Размер копии превышает 32 МБ');
    const raw = serializeWorkspace(parseWorkspace(await file.text()));
    if (!window.confirm('Восстановить данные из файла? Текущие записи будут заменены')) return false;
    await transaction((previous, store) => {
      if (previous !== undefined) store.put(previous, 'before-restore');
      store.put(raw, workspaceKey);
    });
    return true;
  }),
  exportPreviousBackup: safe(async () => {
    const previous = await transaction((_, store) => new Promise<string | undefined>((resolve) => {
      const request = store.get('before-restore');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(undefined);
    }));
    if (!previous) throw new Error('Копия появится после первого восстановления');
    download(previous, 'HodCRM-before-restore.json');
    return true;
  }),
};

const personal = isDesktop ? window.appApi : browser;
export let appApi: AppApi = personal;
export { isDesktop };

export async function activateDemo() {
  let state = newWorkspace();
  const settings = await personal.settings();
  let textScale = settings.ok ? settings.value.textScale : 100;
  const actions = withCommands(async (change) => {
    const updated = structuredClone(state);
    const result = change(updated);
    state = updated;
    return result;
  });
  const today = localDate();
  const relativeDay = (offset: number) => {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    return localDate(date);
  };
  const examples = [
    { name: 'Студия «Форма»', title: 'Редизайн сайта студии', amount: 12500000, stage: 1, task: 'Отправить смету и план работ', day: -1 },
    { name: 'Бюро «Север»', title: 'Лендинг для архитектурного бюро', amount: 8200000, stage: 2, task: 'Согласовать структуру лендинга', day: 0 },
    { name: 'Марка «Линия»', title: 'Каталог для магазина', amount: 14800000, stage: 3, task: 'Показать первый экран', day: 2 },
    { name: 'Кофейня «Двор»', title: 'Сайт и меню кофейни', amount: 5400000, stage: 0 },
    { name: 'Мастерская «Точка»', title: 'Портфолио мастерской', amount: 6900000, stage: 4 },
    { name: 'Иллюстрации «Зерно»', title: 'Сайт иллюстратора', amount: 4800000, stage: 5 },
  ];
  for (const example of examples) {
    const client = await actions.saveClient({
      name: example.name, type: 'company', contact: '', phone: '', email: '', tags: [],
    });
    if (!client.ok) throw new Error(client.error);
    const deal = await actions.saveDeal({
      clientId: client.value, title: example.title, amount: example.amount, stageId: state.stages[example.stage].id, dueDate: relativeDay(10),
    });
    if (!deal.ok) throw new Error(deal.error);
    if (example.task) await actions.saveTask({
      title: example.task, description: '', dueDate: example.day === undefined ? today : relativeDay(example.day),
      completed: false, clientId: client.value, dealId: deal.value,
    });
  }
  appApi = {
    ...actions,
    snapshot: safe(() => state),
    settings: safe(() => ({ ...browserSettings(), textScale, dataDirectory: 'Демонстрационные записи' })),
    setTextScale: safe((scale) => { textScale = scale; }),
    exportBackup: safe(() => false),
    restoreBackup: safe(() => false),
  };
}

export function deactivateDemo() {
  appApi = personal;
}
