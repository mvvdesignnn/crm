import { SelectControl } from '../components/ui/select';
import { appApi, isDesktop } from '../platform';
import { useState } from 'react';
import {
  Database,
  Download,
  FlaskConical,
  FolderLock,
  HardDrive,
  RotateCcw,
  ShieldCheck,
  Type,
} from 'lucide-react';
import { textScales, type TextScale } from '../shared/types';
import { useHub } from './hub';
import { PageTitle } from './primitives';
import { displayDate } from '../shared/domain';
import { uiText } from '../shared/typography';
export function Settings({ openDemo, openingDemo }: { openDemo: () => void; openingDemo: boolean }) {
  const { settings, execute, select, navigate, demo } = useHub();
  const [busy, setBusy] = useState(false);
  const [scaleBusy, setScaleBusy] = useState(false);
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
          <section className="panel settings-panel appearance-panel">
            <div className="section-heading">
              <div>
                <h2>
                  <Type size={19} />
                  {uiText("Текст и читаемость")}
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
                {textScales.map((scale) => <option key={scale} value={scale}>
                  {uiText(scale === 100 ? '100% — исходный размер' : `${scale}% — крупнее на ${scale - 100}%`)}
                </option>)}
              </SelectControl>
            </div>
            <p className="muted settings-description">
              {uiText('Размер текста сохраняется на этом устройстве')}
            </p>
          </section>
          <section className="panel settings-panel data-panel" data-scroll-enter>
            <div className="section-heading">
              <div>
                <h2>
                  <Database size={19} />
                  {uiText("Данные и резервные копии")}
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
                {uiText("Скачать копию до восстановления")}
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
            {!demo && <button className="text-button" onClick={openDemo} disabled={openingDemo}>
              <FlaskConical size={16} /> Демо с примерами
            </button>}
          </section>
      </div>
    </>
  );
}
