import { stageColors, type StageColor } from './stages';

const paletteHues: Record<StageColor, number> = { red: 0, orange: 30, yellow: 60, green: 120, blue: 220, violet: 275 };

export function legacyTagColor(hex: string): StageColor | undefined {
  const [red, green, blue] = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16));
  const highest = Math.max(red, green, blue);
  const chroma = highest - Math.min(red, green, blue);
  if (chroma < 12) return undefined;

  const sector = highest === red ? (green - blue) / chroma
    : highest === green ? 2 + (blue - red) / chroma : 4 + (red - green) / chroma;
  const hue = (sector * 60 + 360) % 360;
  function distance(color: StageColor) {
    const difference = Math.abs(hue - paletteHues[color]);
    return Math.min(difference, 360 - difference);
  }
  return stageColors.reduce((nearest, color) => distance(color) < distance(nearest) ? color : nearest);
}
