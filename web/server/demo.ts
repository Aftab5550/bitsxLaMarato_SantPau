import { networkInterfaces } from 'node:os'
import { join } from 'node:path'
import { createMockApi } from '@/mocks/state'
import { createDemoServer } from './app'
import { startEngine } from './engine-process'
import { createHttpPlanner } from './planner'

const port = Number(process.env.PORT) || 5200

const addresses = Object.values(networkInterfaces())
  .flatMap((items) => items ?? [])
  .filter((item) => item.family === 'IPv4' && !item.internal)
  .map((item) => item.address)

// Un cop compilat, aquest fitxer viu a dist-server/, al costat de dist/.
const distDir = join(import.meta.dirname, '..', 'dist')
const repoRoot = join(import.meta.dirname, '..', '..')

async function main() {
  const engine = await startEngine({ repoRoot })
  const planner = engine.status === 'running' ? createHttpPlanner(engine.url) : undefined

  const cleanup = () => {
    engine.stop()
  }
  process.once('exit', cleanup)
  process.once('SIGINT', () => {
    cleanup()
    process.exit(0)
  })
  process.once('SIGTERM', () => {
    cleanup()
    process.exit(0)
  })

  const mock = createMockApi({ planner })
  mock.warmUp()
  createDemoServer({ mock, distDir, planner })
    .on('error', (error: NodeJS.ErrnoException) => {
      cleanup()
      console.error(error.code === 'EADDRINUSE' ? `El port ${port} ja està ocupat. Prova amb PORT=5201.` : error)
      process.exitCode = 1
    })
    .listen(port, '0.0.0.0', () => {
      console.log(engine.message)
      console.log(`En aquest ordinador: http://127.0.0.1:${port}/`)
      for (const address of addresses) {
        console.log(`Mòbil: http://${address}:${port}/pacient`)
        console.log(`Ordinador: http://${address}:${port}/`)
      }
    })
}

void main()
