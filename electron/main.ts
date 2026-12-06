import { app, BrowserWindow, dialog, ipcMain, protocol, session, shell } from 'electron';
import { join, resolve, extname, sep } from 'node:path';
import { readFile } from 'node:fs/promises';
import { ZodError } from 'zod';
import type { AppApi } from '../src/shared/types';
import { workspaceCommands } from '../src/shared/workspace';
import { isSocialUrl } from '../src/shared/social';
import { readTextScale, saveTextScale } from './preferences';
import { WorkspaceFiles } from './workspace-files';

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true } }]);
const home = 'app://hod-crm/';
const devUrl = app.isPackaged ? undefined : process.env.HOD_CRM_DEV_URL;
const testDirectory = process.env.HOD_CRM_E2E === '1' ? process.env.HOD_CRM_DATA_DIR : undefined;
const directory = testDirectory ? resolve(testDirectory) : join(process.env.LOCALAPPDATA ?? app.getPath('appData'), 'HodCRM');
app.setPath('userData', join(directory, 'window-state'));
let window: BrowserWindow | null = null;
let maintenance: ReturnType<typeof setInterval> | undefined;
let backupWarning: string | null = null;
let fileDialogOpen = false;
let quitPending = false;
const inFlight = new Set<Promise<unknown>>();

function errorText(error: unknown) {
  if (error instanceof ZodError) return error.issues[0]?.message ?? 'Проверь поля формы';
  return error instanceof Error ? error.message : 'Не удалось выполнить действие';
}

function bind<T extends keyof AppApi>(name: T, action: (...args: Parameters<NonNullable<AppApi[T]>>) => unknown) {
  ipcMain.handle(`hub:${name}`, async (event, ...args: Parameters<NonNullable<AppApi[T]>>) => {
    try {
      if (!window || event.sender !== window.webContents || event.senderFrame !== window.webContents.mainFrame ||
          ![home, devUrl ? `${devUrl}/` : null].includes(event.senderFrame?.url ?? ''))
        throw new Error('Доступ запрещён');
      const pending = Promise.resolve().then(() => action(...args));
      inFlight.add(pending);
      try { return { ok: true, value: await pending }; }
      finally { inFlight.delete(pending); }
    } catch (error) {
      return { ok: false, error: errorText(error) };
    }
  });
}

function registerAssets() {
  session.defaultSession.webRequest.onBeforeRequest(({ url }, callback) => {
    const allowed = url.startsWith(home) || url.startsWith('data:') ||
      !!(devUrl && (url.startsWith(`${devUrl}/`) || url.startsWith('ws://127.0.0.1:5187/')));
    callback({ cancel: !allowed });
  });
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  const root = resolve(__dirname, '../dist');
  const types: Record<string, string> = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
    '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png',
  };
  protocol.handle('app', async (request) => {
    try {
      const url = new URL(request.url);
      if (url.host !== 'hod-crm') return new Response('Forbidden', { status: 403 });
      const pathname = decodeURIComponent(url.pathname);
      const file = resolve(root, pathname === '/' ? 'index.html' : `.${pathname}`);
      if (!file.startsWith(root + sep)) return new Response('Forbidden', { status: 403 });
      return new Response(await readFile(file), { headers: {
        'Content-Type': types[extname(file)] ?? 'application/octet-stream',
        'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; object-src 'none'; base-uri 'none'; frame-src 'none'; form-action 'none'",
      } });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}

async function start() {
  registerAssets();
  const files = new WorkspaceFiles(directory);
  const commands = workspaceCommands((change) => files.write(change));
  for (const key of Object.keys(commands) as (keyof typeof commands)[])
    bind(key, commands[key] as (...args: Parameters<AppApi[typeof key]>) => unknown);
  const dailyBackup = () => {
    try { files.daily(); backupWarning = null; }
    catch (error) { backupWarning = `Не удалось создать ежедневную копию. ${errorText(error)}`; }
  };
  bind('snapshot', () => files.read());
  bind('settings', () => ({
    textScale: readTextScale(directory), backups: files.list(), dataDirectory: directory,
    version: app.getVersion(), backupWarning,
  }));
  bind('setTextScale', (scale) => saveTextScale(directory, scale));
  const filters = [{ name: 'Резервная копия CRM', extensions: ['json'] }];
  const withFileDialog = async (action: () => Promise<boolean>) => {
    if (fileDialogOpen || !window) return false;
    fileDialogOpen = true;
    try { return await action(); } finally { fileDialogOpen = false; }
  };
  bind('exportBackup', () => withFileDialog(async () => {
    const choice = await dialog.showSaveDialog(window!, {
      title: 'Сохранить резервную копию', defaultPath: `HodCRM-${new Date().toISOString().slice(0, 10)}.json`, filters,
    });
    if (choice.canceled || !choice.filePath) return false;
    files.export(choice.filePath);
    return true;
  }));
  bind('restoreBackup', () => withFileDialog(async () => {
    const choice = await dialog.showOpenDialog(window!, { title: 'Выбери резервную копию', filters, properties: ['openFile'] });
    if (choice.canceled || !choice.filePaths[0]) return false;
    const result = await dialog.showMessageBox(window!, {
      type: 'warning', message: 'Восстановить данные из копии?',
      detail: 'Текущая база будет сохранена в папке резервных копий',
      buttons: ['Отмена', 'Восстановить'], defaultId: 0, cancelId: 0,
    });
    if (result.response !== 1) return false;
    files.restore(choice.filePaths[0]);
    dailyBackup();
    return true;
  }));
  dailyBackup();
  maintenance = setInterval(dailyBackup, 60_000);
  window = new BrowserWindow({
    width: 1440, height: 940, minWidth: 336, minHeight: 470, title: 'CRM',
    icon: join(app.getAppPath(), 'assets/icon.ico'), backgroundColor: '#f2f0ed', autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true,
      nodeIntegration: false, spellcheck: false, webSecurity: true,
    },
  });
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (isSocialUrl(url)) void shell.openExternal(url).catch((error: unknown) =>
      dialog.showErrorBox('Не удалось открыть ссылку', errorText(error)));
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event) => event.preventDefault());
  window.webContents.on('will-prevent-unload', (event) => {
    const choice = dialog.showMessageBoxSync(window!, {
      type: 'question', message: 'Закрыть приложение без сохранения изменений?',
      buttons: ['Остаться', 'Закрыть без сохранения'], defaultId: 0, cancelId: 0,
    });
    if (choice === 1) event.preventDefault();
  });
  window.on('closed', () => { window = null; });
  await window.loadURL(devUrl ?? home);
}

if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', (event) => {
    if (!inFlight.size || quitPending) return;
    event.preventDefault();
    quitPending = true;
    void Promise.allSettled([...inFlight]).then(() => app.quit());
  });
  app.on('will-quit', () => { if (maintenance) clearInterval(maintenance); });
  void app.whenReady().then(start).catch((error) => {
    dialog.showErrorBox('Ошибка запуска', errorText(error));
    app.quit();
  });
} else app.quit();
