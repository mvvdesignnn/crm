export { uiText } from './typograf';
const pluralRules = new Intl.PluralRules('ru-RU');
export function countLabel(count: number, forms: [string, string, string]): string {
  const rule = pluralRules.select(count);
  return `${count}\u00a0${forms[rule === 'one' ? 0 : rule === 'few' ? 1 : 2]}`;
}
