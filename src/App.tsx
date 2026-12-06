import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import {
  ArrowUpRight, BarChart3, BriefcaseBusiness, CalendarCheck, Check, CircleAlert, CircleDot, FileText, FlaskConical,
  ListTodo, Moon, Search, Settings2, Sun, Users, X,
} from 'lucide-react';
import { Button } from './components/ui/button';
import { activateDemo, appApi, deactivateDemo } from './platform';
import type { Result, Settings, Snapshot } from './shared/types';
import { metrics } from './shared/domain';
import { HubContext, type Editor as EditorType, type Selection, type View } from './ui/hub';
import { Overview } from './ui/Overview';
import { Analytics } from './ui/Analytics';
import { Clients, Deals, Notes, Tasks } from './ui/Lists';
import { Editor } from './ui/Editor';
import { Detail } from './ui/Detail';
import { Settings as SettingsPage } from './ui/Settings';
import { SearchResults } from './ui/SearchResults';
import { useWorkspaceMotion } from './motion';
import { uiText } from './shared/typography';

const navigation = [
  { id: 'overview', label: 'Сегодня', icon: CalendarCheck },
  { id: 'deals', label: 'Сделки', icon: BriefcaseBusiness },
  { id: 'clients', label: 'Клиенты', icon: Users },
  { id: 'tasks', label: 'Задачи', icon: ListTodo },
  { id: 'notes', label: 'Заметки', icon: FileText },
  { id: 'analytics', label: 'Аналитика', icon: BarChart3 },
  { id: 'settings', label: 'Настройки', icon: Settings2 },
] as const;

const navigationGroups = [
  { title: 'Обзор', views: ['overview', 'analytics'] },
  { title: 'Работа', views: ['deals', 'clients', 'tasks', 'notes'] },
] as const;

function storedTheme() {
  try {
    const saved = localStorage.getItem('crm.theme');
    if (saved === 'dark' || saved === 'light') return saved;
  } catch { /* The system setting works without storage. */ }
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
const initialTheme = storedTheme();
document.documentElement.dataset.theme = initialTheme;

export default function App() {
  const [data, setData] = useState<Snapshot | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [view, setView] = useState<View>('overview');
  const [trail, setTrail] = useState<NonNullable<Selection>[]>([]);
  const [editor, setEditor] = useState<EditorType>(null);
  const [search, setSearch] = useState('');
  const [theme, setTheme] = useState(initialTheme);
  const [demo, setDemo] = useState(false);
  const [changingSpace, setChangingSpace] = useState(false);
  const [feedback, setFeedback] = useState<{ error: boolean; text: string; closing?: boolean } | null>(null);
  const [loading, setLoading] = useState(true);
  const searchRef = useRef<HTMLInputElement>(null);
  const listOrigin = useRef<HTMLElement | null>(null);
  const listScroll = useRef(0);
  const selection = trail.at(-1) ?? null;
  const content = useRef<HTMLElement>(null);
  const themeTransition = useRef<ViewTransition | null>(null);
  const reduced = useWorkspaceMotion(content, `${view}:${selection?.id ?? ''}:${demo}:${!!data}`);
  const dismissFeedback = useCallback(() => {
    setFeedback((previous) => reduced || !previous ? null : { ...previous, closing: true });
  }, [reduced]);

  const refresh = useCallback(async () => {
    const source = appApi;
    const [snapshot, config] = await Promise.all([source.snapshot(), source.settings()]);
    if (source !== appApi) return;
    if (!snapshot.ok) throw new Error(snapshot.error);
    setData(snapshot.value);
    if (config.ok) {
      document.documentElement.style.setProperty('--text-scale', String(config.value.textScale / 100));
      setSettings(config.value);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setFeedback(null);
    try { await refresh(); }
    catch (error) {
      setFeedback({ error: true, text: error instanceof Error ? error.message : 'Не удалось открыть данные' });
    } finally { setLoading(false); }
  }, [refresh]);

  useEffect(() => {
    void load();
    const timer = setInterval(() => void refresh().catch(() => {}), 60_000);
    const reread = () => void refresh().catch(() => {});
    window.addEventListener('focus', reread);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', reread);
    };
  }, [load, refresh]);
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && (event.code === 'KeyK' || event.key.toLowerCase() === 'k') && !editor) {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    document.addEventListener('keydown', handle);
    return () => document.removeEventListener('keydown', handle);
  }, [editor]);
  useEffect(() => {
    if (!feedback || (feedback.error && !feedback.closing)) return;
    const timer = feedback.closing ? setTimeout(() => setFeedback(null), 185) : setTimeout(dismissFeedback, 4200);
    return () => clearTimeout(timer);
  }, [feedback, dismissFeedback]);

  function navigate(next: View) {
    if (next !== view || selection) window.scrollTo(0, 0);
    setView(next);
    setTrail([]);
  }

  function select(next: Selection) {
    if (next) {
      if (!selection) {
        listScroll.current = window.scrollY;
        listOrigin.current = document.activeElement as HTMLElement | null;
      }
      setTrail((previous) => [...previous, next]);
      window.scrollTo(0, 0);
    } else {
      setTrail((previous) => previous.slice(0, -1));
      if (trail.length === 1) requestAnimationFrame(() => {
        listOrigin.current?.focus({ preventScroll: true });
        window.scrollTo(0, listScroll.current);
      });
    }
  }

  async function execute<T>(action: Promise<Result<T>>, message?: string): Promise<boolean> {
    try {
      const result = await action;
      if (!result.ok) throw new Error(result.error);
      await refresh();
      if (message) setFeedback({ error: false, text: message });
      return true;
    } catch (error) {
      setFeedback({ error: true, text: error instanceof Error ? error.message : 'Не удалось выполнить действие' });
      return false;
    }
  }

  async function switchWorkspace() {
    if (changingSpace) return;
    setChangingSpace(true);
    try {
      if (demo) deactivateDemo();
      else await activateDemo();
      setDemo(!demo);
      setData(null);
      setSearch('');
      navigate('overview');
      await load();
    } catch (error) {
      setFeedback({ error: true, text: error instanceof Error ? error.message : 'Не удалось переключить базу' });
    } finally { setChangingSpace(false); }
  }

  function switchTheme() {
    const next = theme === 'light' ? 'dark' : 'light';
    const apply = () => {
      document.documentElement.dataset.theme = next;
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next === 'dark' ? '#000000' : '#f2f0ed');
      setTheme(next);
    };
    if (document.startViewTransition && !reduced) {
      themeTransition.current?.skipTransition();
      themeTransition.current = document.startViewTransition(() => flushSync(apply));
    } else apply();
    try { localStorage.setItem('crm.theme', next); } catch { /* Theme still applies for this session. */ }
  }

  const overdue = data ? metrics(data).overdue : 0;
  const activeSection = selection ? (selection.kind === 'client' ? 'clients' : 'deals') : view;
  const restore = async () => {
    const result = await appApi.restoreBackup();
    if (result.ok && result.value) void load();
    else if (!result.ok) setFeedback({ error: true, text: result.error });
  };
  const pages = { overview: Overview, deals: Deals, clients: Clients, tasks: Tasks, notes: Notes, analytics: Analytics, search: SearchResults };
  function navButton(item: (typeof navigation)[number]) {
    return <Button key={item.id} kind="plain"
      className={`nav-item ${activeSection === item.id ? 'active' : ''}`}
      aria-label={item.label}
      title={item.label}
      aria-current={activeSection === item.id ? 'page' : undefined}
      onClick={() => navigate(item.id)}
    >
      <item.icon size={18} />
      <span>{item.label}</span>
      {item.id === 'tasks' && overdue > 0 && <span className="nav-count" title="Просрочено">{overdue}</span>}
    </Button>;
  }
  const Page = view === 'settings' ? null : pages[view];

  return (
    <ErrorBoundary>
      <a className="skip-link" href="#main-content">{uiText("К содержимому")}</a>
      <div className="app-shell">
        <aside className="sidebar">
          <div className="brand">
            <img className="brand-mark" src={new URL('./mark.svg', import.meta.url).href} alt="" width="34" height="34" />
            CRM
          </div>
          <nav aria-label="Навигация CRM">
            {navigationGroups.map(({ title, views }) => (
              <div className="nav-group" role="group" aria-label={title} key={title}>
                <p aria-hidden="true">{title}</p>
                {navigation.filter((item) => (views as readonly View[]).includes(item.id)).map(navButton)}
              </div>
            ))}
            <div className="sidebar-bottom">
              {navigation.filter((item) => item.id === 'settings').map(navButton)}
              <p className="local-status" title="На этом устройстве">
                <CircleDot size={13} aria-hidden="true" /> <span>{uiText('На этом устройстве')}</span>
              </p>
            </div>
          </nav>
        </aside>
        <div className="workspace">
          <header className="topbar">
            <div className="topbar-path"><span>CRM</span><span aria-hidden="true">/</span>
              <strong>{navigation.find((item) => item.id === activeSection)?.label ?? 'Поиск'}</strong>
            </div>
            <div className="topbar-tools">
            <label className="global-search">
              <Search size={17} />
              <input ref={searchRef} aria-label={uiText('Поиск по CRM')} placeholder={uiText('Поиск по CRM')} value={search}
                onChange={(event) => { setSearch(event.target.value); navigate('search'); }}
                onFocus={() => { if (search) navigate('search'); }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') navigate('search');
                  if (event.key === 'Escape') { setSearch(''); navigate('overview'); searchRef.current?.blur(); }
                }}
              />
              {search ? <button className="icon-button compact" aria-label="Очистить поиск" onClick={() => setSearch('')}><X size={15} /></button> : <kbd>Ctrl K</kbd>}
            </label>
            <Button kind="plain" className="icon-button theme-toggle" onClick={switchTheme}
              aria-label={theme === 'light' ? 'Включить тёмную тему' : 'Включить светлую тему'}>
              {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
            </Button>
            </div>
          </header>
          <main id="main-content" className="content" tabIndex={-1} ref={content}>
            {demo && <div className="demo-banner">
              <span><FlaskConical size={16} /> Демонстрационные данные</span>
              <button className="text-button" disabled={changingSpace} onClick={() => void switchWorkspace()}>{uiText("Выйти из демо")}</button>
            </div>}
            {!data ? (
              <div className="startup">
                <h1>{loading ? 'Открываем CRM…' : 'Не удалось открыть данные'}</h1>
                {!loading && <>
                  <p>{feedback?.text}</p>
                  <Button onClick={() => void load()}>Повторить</Button>
                  <Button kind="secondary" onClick={() => void restore()}>{uiText("Восстановить из копии")}</Button>
                </>}
              </div>
            ) : (
              <HubContext.Provider value={{ data, settings, view, search, selection, editor, navigate, select, edit: setEditor, execute, demo }}>
                {settings?.backupWarning && view !== 'settings' && (
                  <div className="notice" role="alert">
                    {settings.backupWarning}
                    <button className="text-button" onClick={() => navigate('settings')}>
                      Открыть настройки <ArrowUpRight size={14} />
                    </button>
                  </div>
                )}
                <div className="view-panel" key={view} hidden={!!selection}>
                  {Page ? <Page /> : <SettingsPage openDemo={() => void switchWorkspace()} openingDemo={changingSpace} />}
                </div>
                {selection && <div className="view-panel" key={selection.id}><Detail /></div>}
                {editor && <Editor key={JSON.stringify(editor)} target={editor} />}
              </HubContext.Provider>
            )}
          </main>
        </div>
        {feedback && data && (
          <div className={`toast ${feedback.error ? 'error' : ''}`} role={feedback.error ? 'alert' : 'status'}
            data-closing={feedback.closing || undefined}>
            {feedback.error ? <CircleAlert size={18} /> : <Check size={18} />}
            <span>{uiText(feedback.text)}</span>
            <button className="icon-button compact" aria-label="Закрыть сообщение" disabled={feedback.closing} onClick={dismissFeedback}>
              <X size={15} />
            </button>
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
}

class ErrorBoundary extends Component<{ children: ReactNode }, { error: string | null }> {
  state: { error: string | null } = { error: null };
  static getDerivedStateFromError(error: Error) { return { error: error.message }; }
  render() {
    return this.state.error ? (
      <div className="startup">
        <h1>{uiText("Не удалось отобразить экран")}</h1>
        <p>{this.state.error}</p>
        <Button onClick={() => location.reload()}>Перезагрузить интерфейс</Button>
      </div>
    ) : this.props.children;
  }
}
