import { createHash } from 'node:crypto'
import { cp, readFile, readdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const output = resolve('dist-web')
await Promise.all([
  cp('pwa/manifest.webmanifest', resolve(output, 'manifest.webmanifest')),
  cp('pwa/icons', resolve(output, 'icons'), { recursive: true }),
])
const index = resolve(output, 'index.html')
const html = await readFile(index, 'utf8')
await writeFile(index, html.replace('</head>', '  <link rel="manifest" href="./manifest.webmanifest">\n    <link rel="apple-touch-icon" href="./icons/icon-192.png">\n  </head>'))

const files = (await readdir(output, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile() && entry.name !== 'sw.js')
  .map((entry) => resolve(entry.parentPath, entry.name).slice(output.length + 1).replaceAll('\\', '/'))
  .sort()

const digest = createHash('sha256')
for (const file of files) {
  digest.update(file)
  digest.update(await readFile(resolve(output, file)))
}
const worker = await readFile('pwa/sw.js', 'utf8')
await writeFile(resolve(output, 'sw.js'), worker
  .replace('__CRM_REVISION__', digest.digest('hex').slice(0, 20))
  .replace('__CRM_ASSETS__', JSON.stringify(files)))
