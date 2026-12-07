import type { Stage } from './types';

export const stageColors = ['green', 'yellow', 'red', 'orange', 'blue', 'violet'] as const;
export type StageColor = (typeof stageColors)[number];
export const stageColorLabels: Record<StageColor, string> = {
  green: 'Зелёный',
  yellow: 'Жёлтый',
  red: 'Красный',
  orange: 'Оранжевый',
  blue: 'Синий',
  violet: 'Фиолетовый',
};
export const stagePalette = [null, ...stageColors] as const;
export const stageColorLabel = (color: StageColor | null) => color ? stageColorLabels[color] : 'Нейтральный';
export const defaultStageColor = (kind: Stage['kind']): StageColor | null =>
  kind === 'won' ? 'green' : kind === 'lost' ? 'red' : null;
export const stageKindLabels: Record<Stage['kind'], string> = { active: 'Рабочий', won: 'Завершено', lost: 'Отказ' };
export const stageOutcome = (kind: Stage['kind'] | undefined) => kind === 'won' || kind === 'lost' ? kind : null;

export function reorderStageIds(ids: string[], source: string, target: string, side: 'before' | 'after') {
  if (source === target || !ids.includes(source) || !ids.includes(target)) return ids;
  const updated = ids.filter((id) => id !== source);
  updated.splice(updated.indexOf(target) + Number(side === 'after'), 0, source);
  return updated.every((id, index) => id === ids[index]) ? ids : updated;
}

export const stageDragType = 'application/x-crm-stage';
export const dealDragType = 'application/x-crm-deal';
export const unassignedStageName = 'Без этапа';
