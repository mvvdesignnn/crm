import { describe, expect, it } from 'vitest';
import { countLabel, uiText } from '../src/shared/typography';

describe('Russian display typography', () => {
  it('keeps prepositions and conjunctions with their following words', () => {
    expect(uiText('Ваши данные остаются у вас')).toBe('Ваши данные остаются у\u00a0вас');
    expect(uiText('Клиенты и сделки в одном месте')).toBe('Клиенты и\u00a0сделки в\u00a0одном месте');
    expect(uiText('Не в срок')).toBe('Не\u00a0в\u00a0срок');
  });
  it('preserves explicit paragraph breaks and existing non-breaking spaces', () => {
    expect(uiText('Клиенты\nи сделки')).toBe('Клиенты\nи\u00a0сделки');
    expect(uiText('на\u00a0устройстве')).toBe('на\u00a0устройстве');
  });
  it.each([
    [0, '0\u00a0записей'],
    [1, '1\u00a0запись'],
    [2, '2\u00a0записи'],
    [11, '11\u00a0записей'],
    [21, '21\u00a0запись'],
    [24, '24\u00a0записи'],
  ])('uses the right noun form for %i', (count, expected) => {
    expect(countLabel(count as number, ['запись', 'записи', 'записей'])).toBe(expected);
  });
});
