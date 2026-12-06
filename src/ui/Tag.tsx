import { tagColors } from '../shared/tag-colors';
import { uiText } from '../shared/typography';
export function Tag({ name, color }: { name: string; color?: string }) {
  const hex = typeof color === 'string' && /^#[\da-f]{6}$/i.test(color) ? color : undefined;
  return (
    <span className="tag client-tag" title={name} style={tagColors(hex)} data-tag-color={hex ?? 'neutral'}>
      {uiText(name)}
    </span>
  );
}
