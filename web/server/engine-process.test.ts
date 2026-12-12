// @vitest-environment node
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { findEnginePython, startEngine } from './engine-process'

let tempDir: string | null = null
let healthServer: Server | null = null

afterEach(async () => {
  if (tempDir) {
    rmSync(tempDir, { recursive: true, force: true })
    tempDir = null
  }
  if (healthServer) {
    healthServer.closeAllConnections()
    await new Promise((resolve) => healthServer!.close(resolve))
    healthServer = null
  }
})

describe('engine-process', () => {
  it('sense .venv la demo arrenca igualment i avisa sense fallar', async () => {
    tempDir = mkdtempSync(join(tmpdir(), 'ruta-no-venv-'))
    expect(findEnginePython(tempDir)).toBeNull()

    const handle = await startEngine({
      repoRoot: tempDir,
      engineUrl: 'http://127.0.0.1:1',
      startupTimeoutMs: 500,
    })

    expect(handle.status).toBe('unavailable')
    expect(handle.owned).toBe(false)
    expect(handle.message).toContain('Motor: no disponible')
    expect(handle.message).toContain('requirements.txt')
    expect(() => handle.stop()).not.toThrow()
  })

  it('si ja hi ha un motor escoltant a ENGINE_URL, el fa servir sense arrencar-ne un altre', async () => {
    healthServer = createServer((req, res) => {
      if (req.url === '/api/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ status: 'ok' }))
        return
      }
      res.writeHead(404)
      res.end()
    })
    await new Promise<void>((resolve) => healthServer!.listen(0, '127.0.0.1', resolve))
    const url = `http://127.0.0.1:${(healthServer.address() as AddressInfo).port}`

    tempDir = mkdtempSync(join(tmpdir(), 'ruta-existing-engine-'))
    const handle = await startEngine({ repoRoot: tempDir, engineUrl: url })

    expect(handle.status).toBe('running')
    expect(handle.owned).toBe(false)
    expect(handle.message).toBe('Motor: en marxa')
    handle.stop()
  })
})
