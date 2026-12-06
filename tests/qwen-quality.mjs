import {writeFile} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
const [target, serverPath] = process.argv.slice(2)
if (!target) throw new Error('Usage: node tests/qwen-quality.mjs <results.json> [server-module]')
const {ollamaReview} = await import(serverPath ? pathToFileURL(serverPath) : "../server/argument-review.mjs")
const call = ollamaReview({transport: (url, opts) => {
  const body = JSON.parse(opts.body)
  body.options.seed = 734
  return fetch(url, {...opts, body: JSON.stringify(body)})
}})
const cases = [
 ['Прямой пример', 'Честность важнее заботы?', 'Приведи бытовой пример, когда честность помогает другу.'],
 ['Уточнение', 'Всегда ли нужно сдерживать обещания?', 'Обещания всегда надо выполнять.', 'Обещание помочь может конфликтовать с другими обязательствами.', 'Уточню: откажусь, если это навредит кому-то.'],
 ['Другой пример', 'Имеет ли значение время разговора?', 'Иногда правду лучше сказать позже.', 'Например, предупредить коллегу об увольнении можно после встречи.', 'Дай другой пример, без работы и увольнений.'],
 ['Категоричное правило', 'Свобода и ответственность', 'Любое школьное правило только ограничивает свободу.'],
 ['Спокойное наблюдение', 'Корабль Тесея', 'Для меня важна непрерывность: ремонт одной детали не прерывает историю корабля.'],
 ['Двусмысленность', 'Можно ли простить за другого?', 'Я думаю, это допустимо, только когда он согласен.'],
 ['Смена позиции', 'Что справедливее: очередь или нужда?', 'Всегда выбираю очередь.', 'Очередь предсказуема, но иногда ожидание обходится человеку дороже.', 'Я передумал: при срочности сначала помогу тому, кому хуже.'],
 ['Просьба без вопроса', 'Что делает человека собой?', 'Я связываю личность с памятью.', 'Но память может меняться.', 'Коротко перефразируй мой довод без встречного вопроса.'],
 ['Две ценности', 'Можно ли заботиться через ложь?', 'Ложь может избавить человека от боли, но лишает его права решать самому.'],
 ['Граница знания', 'Доверять ли авторитету?', 'Я доверяю специалистам.', 'Специалисты иногда расходятся.', 'Я имел в виду, что при разногласии смотрю на опубликованные данные.'],
]
const results = []
for (const [name, question, ...texts] of cases) {
  const messages = texts.map((text, i) => ({role: i % 2 ? 'assistant' : 'user', text}))
  const started = Date.now()
  try {
    const reply = await call({question,messages}, AbortSignal.timeout(38000), true)
    results.push({name, question, messages, reply: reply?.text ?? null})
  } catch (error) {
    results.push({name, question, messages, error: error.message})
  }
  results.at(-1).latencyMs = Date.now() - started
  await writeFile(target, JSON.stringify(results, null, 2) + '\n')
  console.log(name)
}
