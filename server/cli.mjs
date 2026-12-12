import { homedir } from 'node:os'
import { join } from 'node:path'
import { start } from './start.mjs'
const server = await start(process.env.GROKLOCAL_DATA || join(homedir(), '.groklocal'))
console.log('groklocal • 本机私密链接 / Private local URL\n' + server.url)
let closing = false
for (const signal of ['SIGTERM', 'SIGINT'])
  process.on(signal, async () => {
    if (closing) return
    closing = true
    await server.close()
    process.exit(0)
  })
