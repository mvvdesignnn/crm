type RGB = [number, number, number];
const mix = (a: RGB, b: RGB, ratio: number): RGB =>
  a.map((v, i) => Math.round(v * (1 - ratio) + b[i] * ratio)) as RGB;
const luminance = (rgb: RGB) =>
  rgb
    .map((v) => v / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
export function tagColors(
  color?: string,
): { color: string; backgroundColor: string; borderColor: string } | undefined {
  if (!color || !/^#[\da-f]{6}$/i.test(color)) return;
  const rgb = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)) as RGB;
  const background = mix([28, 28, 28], rgb, 0.18);
  let foreground = rgb;
  for (
    let amount = 0;
    (luminance(foreground) + 0.05) / (luminance(background) + 0.05) < 4.5 && amount <= 1;
    amount += 0.05
  )
    foreground = mix(rgb, [255, 255, 255], amount);
  const css = (value: RGB) => `rgb(${value.join(', ')})`;
  return {
    color: css(foreground),
    backgroundColor: css(background),
    borderColor: css(mix([38, 38, 38], rgb, 0.45)),
  };
}
