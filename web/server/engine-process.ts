/**
 * Arrenca el motor de planificació (FastAPI + OR-Tools) juntament amb `npm run demo`
 * si hi ha un entorn Python preparat. Si no hi és, la demo arrenca igualment amb les
 * alternatives preparades.
 */
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULT_ENGINE_URL } from './planner'

export interface EngineHandle {
  status: 'running' | 'unavailable'
  url: string
  owned: boolean
  message: string
  stop: () => void
}

export interface StartEngineOptions {
  repoRoot: string
  engineUrl?: string
  startupTimeoutMs?: number
}

const INSTALL_HINT =
  'Motor: no disponible, es faran servir les alternatives preparades\n' +
  '  Per activar-lo: python -m venv .venv && .venv/bin/pip install -r backend/requirements.txt'

export function findEnginePython(repoRoot: string): string | null {
  const candidates = [
    join(repoRoot, 'backend', '.venv', 'Scripts', 'python.exe'),
    join(repoRoot, 'backend', '.venv', 'bin', 'python'),
    join(repoRoot, '.venv', 'Scripts', 'python.exe'),
    join(repoRoot, '.venv', 'bin', 'python'),
  ]
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate
  }
  return null
}

export async function isEngineHealthy(baseUrl: string, timeoutMs = 800): Promise<boolean> {
  try {
    const response = await fetch(`${baseUrl.replace(/\/+$/, '')}/api/health`, {
      signal: AbortSignal.timeout(timeoutMs),
    })
    return response.ok
  } catch {
    return false
  }
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function stopChild(child: ChildProcess) {
  if (child.exitCode === null && !child.killed) {
    child.kill()
  }
}

export async function startEngine({
  repoRoot,
  engineUrl = process.env.ENGINE_URL || DEFAULT_ENGINE_URL,
  startupTimeoutMs = 60_000,
}: StartEngineOptions): Promise<EngineHandle> {
  const url = engineUrl.replace(/\/+$/, '')

  if (await isEngineHealthy(url)) {
    return {
      status: 'running',
      url,
      owned: false,
      message: 'Motor: en marxa',
      stop: () => {},
    }
  }

  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return { status: 'unavailable', url, owned: false, message: INSTALL_HINT, stop: () => {} }
  }

  const isLocal = parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost'
  const python = isLocal ? findEnginePython(repoRoot) : null
  if (!python) {
    return { status: 'unavailable', url, owned: false, message: INSTALL_HINT, stop: () => {} }
  }

  const port = parsed.port || '8001'
  const child = spawn(
    python,
    ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', port],
    {
      cwd: join(repoRoot, 'backend'),
      stdio: ['ignore', 'ignore', 'pipe'],
    },
  )

  let exited = false
  child.once('exit', () => {
    exited = true
  })
  child.once('error', () => {
    exited = true
  })

  // En fred, importar OR-Tools pot trigar força més que les vegades següents.
  console.log('Motor: arrencant...')
  const deadline = Date.now() + startupTimeoutMs
  while (!exited && Date.now() < deadline) {
    if (await isEngineHealthy(url, 500)) {
      return {
        status: 'running',
        url,
        owned: true,
        message: 'Motor: en marxa',
        stop: () => stopChild(child),
      }
    }
    await sleep(150)
  }

  stopChild(child)
  return { status: 'unavailable', url, owned: false, message: INSTALL_HINT, stop: () => {} }
}
