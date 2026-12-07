import { defaultStageColor, stageColorLabel, stageKindLabels, stagePalette, unassignedStageName, type StageColor } from '../shared/stages';
import type { DealResult, Stage } from '../shared/types';
import { uiText } from '../shared/typography';

export function StageLabel({ stage, outcome }: { stage?: Stage | null; outcome?: DealResult | null }) {
  if (stage === undefined) return <span className="muted">{uiText('Не выбран')}</span>;
  const name = stage?.name ?? (outcome ? stageKindLabels[outcome] : unassignedStageName);
  const color = stage ? stage.color : outcome ? defaultStageColor(outcome) : null;
  return <span className="stage-label" data-stage-color={color ?? 'neutral'} title={name}>
    <span className="stage-swatch" aria-hidden="true" />
    <span className="stage-name">{uiText(name)}</span>
  </span>;
}

export function StagePalette({ value, onChange }: { value: StageColor | null; onChange: (value: StageColor | null) => void }) {
  return <fieldset className="stage-palette">
    <legend>Цвет метки</legend>
    <div className="stage-palette-list">
      {stagePalette.map((color) => (
        <label key={color ?? 'neutral'} data-stage-color={color ?? 'neutral'}>
          <input type="radio" name="stage-color" checked={value === color} onChange={() => onChange(color)} />
          <span className="stage-swatch" aria-hidden="true" />
          <span>{stageColorLabel(color)}</span>
        </label>
      ))}
    </div>
  </fieldset>;
}
