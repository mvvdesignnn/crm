import { stageColorLabels, stageColors, type StageColor } from '../shared/stages';
import type { Stage } from '../shared/types';
import { uiText } from '../shared/typography';

export function StageLabel({ stage }: { stage?: Stage }) {
  if (!stage) return <span className="muted">{uiText("Не выбран")}</span>;
  const name = uiText(stage.name);
  return <span className="stage-label" data-stage-color={stage.color ?? 'neutral'} title={stage.name}>
    <span className="stage-swatch" aria-hidden="true" />
    <span className="stage-name">{name}</span>
  </span>;
}

export function StagePalette({ value, onChange }: { value: StageColor | null; onChange: (value: StageColor | null) => void }) {
  return <fieldset className="stage-palette">
    <legend>Цвет метки</legend>
    <div className="stage-palette-list">
      {([null, ...stageColors] as const).map((color) => (
        <label key={color ?? 'neutral'} data-stage-color={color ?? 'neutral'}>
          <input type="radio" name="stage-color" checked={value === color} onChange={() => onChange(color)} />
          <span className="stage-swatch" aria-hidden="true" />
          <span>{color ? stageColorLabels[color] : 'Нейтральный'}</span>
        </label>
      ))}
    </div>
  </fieldset>;
}
