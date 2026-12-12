import { networkInterfaces } from 'node:os'
import { join } from 'node:path'
import { createMockApi } from '@/mocks/state'
import { createDemoServer } from './app'

const port = Number(process.env.PORT) || 5200

const addresses = Object.values(networkInterfaces())
  .flatMap((items) => items ?? [])
  .filter((item) => item.family === 'IPv4' && !item.internal)
  .map((item) => item.address)

// Un cop compilat, aquest fitxer viu a dist-server/, al costat de dist/.
createDemoServer({ mock: createMockApi(), distDir: join(import.meta.dirname, '..', 'dist') })
  .on('error', (error: NodeJS.ErrnoException) => {
    console.error(error.code === 'EADDRINUSE' ? `El port ${port} ja està ocupat. Prova amb PORT=5201.` : error)
    process.exitCode = 1
  })
  .listen(port, '0.0.0.0', () => {
    console.log(`En aquest ordinador: http://127.0.0.1:${port}/`)
    for (const address of addresses) {
      console.log(`Mòbil: http://${address}:${port}/pacient`)
      console.log(`Ordinador: http://${address}:${port}/`)
    }
  })
