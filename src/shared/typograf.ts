import Typograf from 'typograf'

const extraPrepositions = 'благодаря|вблизи|вдоль|взамен|включая|вместо|вне|внутри|вокруг|вопреки|возле|из-за|из-под|исключая|кроме|между|мимо|над|навстречу|напротив|насч[её]т|около|перед|позади|помимо|после|посредством|против|ради|сверх|сквозь|согласно|спустя|среди|через'
Typograf.setData({ 'ru/shortWord': `${Typograf.getData('ru/shortWord')}|${extraPrepositions}` })

const typography = new Typograf({
  locale: 'ru',
  disableRule: '*',
  enableRule: ['common/nbsp/afterShortWordByList', 'common/nbsp/afterNumber', 'ru/nbsp/beforeParticle'],
})

export function uiText(value: string) {
  return value.includes(' ') && /[а-яё]/i.test(value) ? typography.execute(value) : value
}
