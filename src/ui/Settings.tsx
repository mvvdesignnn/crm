import { SelectControl } from '../components/ui/select';
import { appApi, isDesktop } from '../platform';
import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Database,
  Download,
  FolderLock,
  HardDrive,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  ShieldCheck,
  Type,
} from 'lucide-react';
import type { TextScale } from '../shared/types';
import { useHub } from './hub';
import { PageTitle } from './primitives';
import { displayDate } from '../shared/domain';
import { uiText } from '../shared/typography';
export function Settings() {
  const { data, settings, edit, execute, select, navigate, demo } = useHub();
  const [deleting, setDeleting] = useState<string | null>(null);
  const [replacement, setReplacement] = useState('');
  const [busy, setBusy] = useState(false);
  const [scaleBusy, setScaleBusy] = useState(false);
  const active = data.stages.filter((s) => s.kind === 'active');
  const reorder = (index: number, direction: number) => {
    const ids = active.map((s) => s.id);
    [ids[index], ids[index + direction]] = [ids[index + direction], ids[index]];
    void execute(appApi.reorderStages(ids), 'Порядок этапов сохранён');
  };
  const restore = async () => {
    setBusy(true);
    try {
      const result = await appApi.restoreBackup();
      if (result.ok && !result.value) return;
      if (await execute(Promise.resolve(result), 'Данные восстановлены')) {
        select(null);
        navigate('overview');
      }
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <PageTitle

        title="Настройки"
      />
      <div className="settings-grid">
        <div>
          <section className="panel settings-panel appearance-panel">
            <div className="section-heading">
              <div>
                <h2>
                  <Type size={19} />
                  Текст и читаемость
                </h2>
              </div>
            </div>
            <div className="field text-scale-field">
              <label htmlFor="text-scale">Масштаб текста</label>
              <SelectControl
                id="text-scale"
                value={settings?.textScale ?? 100}
                disabled={!settings || scaleBusy}
                onChange={async (event) => {
                  const scale = Number(event.target.value) as TextScale;
                  setScaleBusy(true);
                  try {
                    await execute(appApi.setTextScale(scale), 'Масштаб текста сохранён');
                  } finally {
                    setScaleBusy(false);
                  }
                }}
              >
                <option value={100}>100% — исходный размер</option>
                <option value={125}>125% — крупнее на 25%</option>
                <option value={150}>150% — крупнее на 50%</option>
              </SelectControl>
            </div>
            <p className="muted settings-description">
              {uiText('Размер текста сохраняется на этом устройстве')}
            </p>
          </section>
          <section className="panel settings-panel" data-scroll-enter>
            <div className="section-heading">
              <div>
                <h2>
                  <Database size={19} />
                  Данные и резервные копии
                </h2>
                <p>{uiText('Хранятся исключительно на этом устройстве')}</p>
              </div>
              <ShieldCheck size={22} />
            </div>
            <div className="storage-location">
              <HardDrive size={22} />
              <div>
                <span>{isDesktop ? 'Папка данных' : 'Хранилище'}</span>
                <code>{settings?.dataDirectory ?? 'Загрузка…'}</code>
              </div>
            </div>
            <p className="muted settings-description">
              {uiText(
                isDesktop
                  ? 'CRM хранит 14 ежедневных копий. Файл JSON можно перенести между Windows и браузером'
                  : 'Файл JSON можно перенести между браузером и Windows. Копия перед восстановлением сохраняется в этом браузере',
              )}
            </p>
            {settings?.backupWarning && (
              <div className="notice" role="alert">
                {settings.backupWarning}
              </div>
            )}
            <div className="settings-actions">
              <button
                className="primary"
                disabled={busy || demo}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const result = await appApi.exportBackup();
                    if (result.ok && !result.value) return;
                    await execute(Promise.resolve(result), 'Резервная копия сохранена');
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Download size={16} />
                Сохранить копию
              </button>
              <button className="secondary" disabled={busy || demo} onClick={() => void restore()}>
                <RotateCcw size={16} />
                {busy ? 'Подожди…' : 'Восстановить из файла'}
              </button>
              {appApi.exportPreviousBackup && <button className="secondary" disabled={busy || demo}
                onClick={() => void execute(appApi.exportPreviousBackup!(), 'Страховочная копия сохранена')}>
                Скачать копию до восстановления
              </button>}
            </div>
            {isDesktop && <div className="backup-list">
              <h3>Последние копии</h3>
              {settings?.backups.length ? (
                settings.backups.slice(0, 6).map((b) => (
                  <div className="backup-row" key={b.name}>
                    <span>
                      <FolderLock size={15} />
                      {b.name}
                    </span>
                    <span>
                      {displayDate(b.createdAt)} · {Math.ceil(b.size / 1024)} КБ
                    </span>
                  </div>
                ))
              ) : (
                <p className="muted">Автоматических копий пока нет</p>
              )}
            </div>}
          </section>
          <section className="panel settings-panel about" data-scroll-enter>
            <h2>
              CRM{settings && <span className="tag">v{settings.version}</span>}
            </h2>
            <p className="muted">
              {uiText('Локальные данные, валюта — рубли')}
            </p>
          </section>
        </div>
        <section className="panel settings-panel">
          <div className="section-heading">
            <div>
              <h2>Воронка сделок</h2>
              <p>{uiText('Настрой этапы под свой процесс')}</p>
            </div>
            <button
              className="icon-button"
              aria-label="Добавить этап"
              onClick={() => edit({ kind: 'stage' })}
            >
              <Plus size={18} />
            </button>
          </div>
          <div className="stage-settings">
            {data.stages.map((stage) => {
              const index = active.findIndex((s) => s.id === stage.id);
              return (
                <div key={stage.id} className="stage-setting">
                  <div className="stage-setting-main">
                    <span className={`stage-dot ${stage.kind}`} />
                    <div>
                      <strong>{stage.name}</strong>
                      <small>
                        {stage.kind === 'active'
                          ? 'Активный этап'
                          : stage.kind === 'won'
                            ? 'Завершено · итоговый'
                            : 'Отказ · итоговый'}
                      </small>
                    </div>
                  </div>
                  <div className="stage-controls">
                    {stage.kind === 'active' && (
                      <>
                        <button
                          className="icon-button compact"
                          aria-label={`Поднять ${stage.name}`}
                          disabled={index === 0}
                          onClick={() => reorder(index, -1)}
                        >
                          <ArrowUp size={14} />
                        </button>
                        <button
                          className="icon-button compact"
                          aria-label={`Опустить ${stage.name}`}
                          disabled={index === active.length - 1}
                          onClick={() => reorder(index, 1)}
                        >
                          <ArrowDown size={14} />
                        </button>
                      </>
                    )}
                    <button
                      className="icon-button compact"
                      aria-label={`Переименовать ${stage.name}`}
                      onClick={() => edit({ kind: 'stage', id: stage.id })}
                    >
                      <Pencil size={14} />
                    </button>
                    {stage.kind === 'active' && (
                      <button
                        className="icon-button compact"
                        aria-label={`Удалить ${stage.name}`}
                        disabled={active.length === 1}
                        onClick={() => {
                          setDeleting(stage.id);
                          setReplacement('');
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                  {deleting === stage.id && (
                    <div className="delete-stage">
                      <p>Перенести связанные сделки в другой этап, затем удалить «{stage.name}»?</p>
                      <SelectControl
                        aria-label="Этап для переноса"
                        value={replacement}
                        onChange={(e) => setReplacement(e.target.value)}
                      >
                        <option value="">Выбери замену</option>
                        {data.stages
                          .filter((s) => s.id !== stage.id)
                          .map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                      </SelectControl>
                      <div>
                        <button className="secondary" onClick={() => setDeleting(null)}>
                          Отмена
                        </button>
                        <button
                          className="primary"
                          disabled={!replacement}
                          onClick={async () => {
                            if (
                              await execute(
                                appApi.deleteStage(stage.id, replacement),
                                'Этап удалён, сделки перенесены',
                              )
                            )
                              setDeleting(null);
                          }}
                        >
                          Удалить этап
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          <p className="form-hint">
            {uiText('Итоговые этапы можно переименовать. Их смысл и расчёт показателей сохраняются.')}
          </p>
        </section>
      </div>
    </>
  );
}
