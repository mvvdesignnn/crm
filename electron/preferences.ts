import { readFileSync, writeFileSync, renameSync, unlinkSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { TextScale } from '../src/shared/types';

const textScaleSchema = z.union([z.literal(100), z.literal(125), z.literal(150)]);
export function readTextScale(directory: string): TextScale {
  try {
    const value = JSON.parse(readFileSync(join(directory, 'appearance.json'), 'utf8'));
    return textScaleSchema.parse(value.textScale);
  } catch {
    return 100;
  }
}
export function saveTextScale(directory: string, scale: TextScale): void {
  const textScale = textScaleSchema.parse(scale);
  const destination = join(directory, 'appearance.json');
  const temporary = join(directory, `appearance-${randomUUID()}.tmp`);
  try {
    writeFileSync(temporary, JSON.stringify({ textScale }), { encoding: 'utf8', flag: 'wx', flush: true });
    renameSync(temporary, destination);
  } finally {
    if (existsSync(temporary)) unlinkSync(temporary);
  }
}
