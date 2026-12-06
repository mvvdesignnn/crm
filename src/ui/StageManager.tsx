import { useState, type DragEvent } from 'react';
import { ArrowDown, ArrowUp, GripVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import { SelectControl } from '../components/ui/select';
import { appApi } from '../platform';
import { reorderStageIds, stageDragType } from '../shared/stages';
import { uiText } from '../shared/typography';
import { useHub } from './hub';
import { StageLabel } from './StageLabel';

export function useStageDrag(axis: 'x' | 'y') {
  const { data, execute } = useHub();
  const ids = data.stages.filter((stage) => stage.kind === 'active').map((stage) => stage.id);
  const [target, setTarget] = useState<{ id: string; side: 'before' | 'after' } | null>(null);

  function move(source: string, destination: string, side: 'before' | 'after') {
    const updated = reorderStageIds(ids, source, destination, side);
    if (updated !== ids) void execute(appApi.reorderStages(updated), 'Порядок этапов сохранён');
  }
  function start(event: DragEvent, id: string) {
    event.dataTransfer.setData(stageDragType, id);
    event.dataTransfer.effectAllowed = 'move';
  }
  function sideFor(event: DragEvent) {
    const rect = event.currentTarget.getBoundingClientRect();
    return (axis === 'x' ? event.clientX < rect.left + rect.width / 2 : event.clientY < rect.top + rect.height / 2)
      ? 'before' : 'after';
  }
  function over(event: DragEvent, id: string) {
    if (!ids.includes(id)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    const side = sideFor(event);
    setTarget((previous) => previous?.id === id && previous.side === side ? previous : { id, side });
  }
  function drop(event: DragEvent, id: string) {
    event.preventDefault();
    setTarget(null);
    move(event.dataTransfer.getData(stageDragType), id, sideFor(event));
  }
  function leave(event: DragEvent) {
    if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setTarget(null);
  }
  return { ids, target, move, start, over, drop, leave, end: () => setTarget(null) };
}

export function StageManager() {
  const { data, edit, execute } = useHub();
  const drag = useStageDrag('y');
  const [deleting, setDeleting] = useState<string | null>(null);
  const [replacement, setReplacement] = useState('');
  const [busy, setBusy] = useState(false);

  return <section className="panel stage-manager" id="deal-stages" aria-labelledby="deal-stages-title">
    <div className="section-heading">
      <div>
        <h2 id="deal-stages-title">Этапы воронки</h2>
        <p>{uiText('Перетащи рабочий этап или используй стрелки. Нажми на метку, чтобы изменить её цвет')}</p>
      </div>
      <button className="secondary" onClick={() => edit({ kind: 'stage' })}><Plus size={16} /> Добавить этап</button>
    </div>
    <div className="stage-settings">
      {data.stages.map((stage) => {
        const index = drag.ids.indexOf(stage.id);
        const affected = data.deals.some((deal) => deal.stageId === stage.id);
        return <div key={stage.id} className="stage-setting" data-drop={drag.target?.id === stage.id ? drag.target.side : undefined}
          onDragOver={(event) => { if (event.dataTransfer.types.includes(stageDragType)) drag.over(event, stage.id); }}
          onDragLeave={drag.leave}
          onDrop={(event) => { if (event.dataTransfer.types.includes(stageDragType)) drag.drop(event, stage.id); }}>
          <div className="stage-setting-main">
            {index >= 0 && <span className="stage-grip" draggable onDragStart={(event) => drag.start(event, stage.id)}
              onDragEnd={drag.end}><GripVertical size={17} /></span>}
            <button className="stage-label-button" onClick={() => edit({ kind: 'stage', id: stage.id })}
              aria-label={uiText(`Изменить этап «${stage.name}»`)}><StageLabel stage={stage} /></button>
            {index < 0 && <small>Итоговый этап</small>}
          </div>
          <div className="stage-controls">
            {index >= 0 && <>
              <button className="icon-button compact" aria-label={uiText(`Поднять «${stage.name}»`)} disabled={index === 0}
                onClick={() => drag.move(stage.id, drag.ids[index - 1], 'before')}><ArrowUp size={16} /></button>
              <button className="icon-button compact" aria-label={uiText(`Опустить «${stage.name}»`)} disabled={index === drag.ids.length - 1}
                onClick={() => drag.move(stage.id, drag.ids[index + 1], 'after')}><ArrowDown size={16} /></button>
            </>}
            <button className="icon-button compact" aria-label={uiText(`Редактировать «${stage.name}»`)}
              onClick={() => edit({ kind: 'stage', id: stage.id })}><Pencil size={15} /></button>
            {index >= 0 && <button className="icon-button compact" aria-label={uiText(`Удалить «${stage.name}»`)}
              disabled={drag.ids.length < 2} onClick={() => { setDeleting(stage.id); setReplacement(''); }}>
              <Trash2 size={15} />
            </button>}
          </div>
          {deleting === stage.id && <div className="delete-stage">
            <p>{uiText(affected ? `Куда перенести сделки с этапа «${stage.name}» перед удалением?` : `Удалить этап «${stage.name}»?`)}</p>
            {affected && <SelectControl aria-label={uiText("Этап для переноса")} value={replacement} onChange={(e) => setReplacement(e.target.value)}>
              <option value="">Выбери этап</option>
              {data.stages.filter((entry) => entry.id !== stage.id).map((entry) => <option key={entry.id} value={entry.id}>{uiText(entry.name)}</option>)}
            </SelectControl>}
            <div>
              <button className="secondary" disabled={busy} onClick={() => setDeleting(null)}>Отмена</button>
              <button className="primary" disabled={busy || (affected && !replacement)} onClick={async () => {
                setBusy(true);
                try {
                  if (await execute(appApi.deleteStage(stage.id, replacement || null), affected ? 'Этап удалён, сделки перенесены' : 'Этап удалён'))
                    setDeleting(null);
                } finally { setBusy(false); }
              }}>Удалить этап</button>
            </div>
          </div>}
        </div>;
      })}
    </div>
  </section>;
}
