import type { StageColor } from '../shared/stages';
import { uiText } from '../shared/typography';
export function Tag({ name, color }: { name: string; color?: StageColor }) {
  return (
    <span className="tag client-tag" title={name} data-stage-color={color ?? 'neutral'}>
      {uiText(name)}
    </span>
  );
}
