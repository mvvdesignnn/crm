import Typograf from 'typograf'

const extraPrepositions = 'вблизи|вдоль|вместо|вне|внутри|вокруг|вопреки|возле|из-за|из-под|кроме|между|мимо|над|навстречу|напротив|насч[её]т|около|перед|после|против|ради|сверх|сквозь|согласно|среди|через'
Typograf.setData({ 'ru/shortWord': `${Typograf.getData('ru/shortWord')}|${extraPrepositions}` })

const typography = new Typograf({
  locale: 'ru',
  disableRule: '*',
  enableRule: ['common/nbsp/afterShortWordByList', 'common/nbsp/afterNumber', 'ru/nbsp/beforeParticle'],
})

export function uiText(value: string) {
  return value.includes(' ') && /[а-яё]/i.test(value) ? typography.execute(value) : value
}
