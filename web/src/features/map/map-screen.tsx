import { ChevronRight, Crosshair, ExternalLink, Network, Search, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useCan, useSession } from '@/app/session'
import type { View } from '@/app/permissions'
import { cn } from '@/lib/utils'
import {
  COMMUNITIES, EDGES, EDGE_NAMES, KIND_NAMES, NODES, ROLE_NAMES, resolveRoles,
  type EdgeKind, type MapNode, type RoleKey,
} from './graph-data'

interface SimNode extends MapNode {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  fixed: boolean
}

const BG = '#10141d'
const PANEL = '#161b26'
const COLOR = new Map(COMMUNITIES.map((c) => [c.id, c.color]))
const RADIUS: Record<MapNode['kind'], number> = { rol: 11, pantalla: 8.5, funcio: 4.5, dada: 5.5, comu: 4.5 }
const LENGTH: Record<EdgeKind, number> = { conte: 34, acces: 120, usa: 110, enllac: 120 }
const STRENGTH: Record<EdgeKind, number> = { conte: 0.09, acces: 0.012, usa: 0.01, enllac: 0.008 }
const ROLE_ORDER: RoleKey[] = ['direccio', 'responsable', 'coordinacio']

/** Ruta → vista, per saber si el rol actual pot obrir la pantalla. */
const VIEW_OF: Record<string, View | undefined> = {
  '/': 'control', '/agenda': 'agenda', '/imprevistos': 'incidents', '/imprevistos/E01': 'incidents',
  '/participants': 'participants', '/participants/P001': 'participants', '/metges': 'doctors', '/capacitat': 'capacity',
  '/estudis': 'studies', '/estudis/importar': 'studies', '/registre': 'audit', '/canvis': 'control', '/el-meu-dia': 'my_day', '/chat': 'chat',
}

export function MapScreen() {
  const [view, setView] = useState<'graf' | 'arbre'>('graf')
  const [hidden, setHidden] = useState<Set<string>>(new Set())
  const [role, setRole] = useState<RoleKey | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const roles = useMemo(() => resolveRoles(), [])
  const navigate = useNavigate()
  const location = useLocation()
  // Tancar torna a la pantalla d'on s'ha vingut (o al Centre de control si s'ha obert directament).
  const from = (location.state as { from?: string } | null)?.from
  // Ruta explícita (no l'historial del navegador, que dins d'algunes finestres no funciona).
  const close = () => void navigate(from && !from.startsWith('/mapa') ? from : '/', { replace: true })
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const counts = useMemo(() => {
    const map = new Map<string, number>()
    for (const node of NODES) map.set(node.community, (map.get(node.community) ?? 0) + 1)
    return map
  }, [])
  const allOn = hidden.size === 0
  const toggle = (id: string) =>
    setHidden((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    return NODES.filter((node) => node.label.toLowerCase().includes(q) || node.detail.toLowerCase().includes(q)).slice(0, 8)
  }, [query])

  return (
    <div className="flex min-h-0 flex-1 flex-col" style={{ background: BG }}>
      <title>Mapa de funcionalitats | La Meva Ruta</title>
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-b px-6 py-3" style={{ borderColor: '#262d3b' }}>
        <Network className="size-5 text-[#a0cbe8]" aria-hidden />
        <div className="mr-2">
          <h1 className="text-[17px] font-semibold text-white">Mapa de funcionalitats</h1>
          <p className="text-mini text-[#8b95a7]">
            {NODES.length} elements · {EDGES.length} connexions · {COMMUNITIES.length} comunitats
          </p>
        </div>
        <div className="flex rounded-control border border-[#2c3445] p-0.5" role="tablist" aria-label="Vista">
          {(['graf', 'arbre'] as const).map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={view === item}
              onClick={() => setView(item)}
              className={cn(
                'rounded-[6px] px-3 py-1 text-small font-semibold',
                view === item ? 'bg-[#2c3445] text-white' : 'text-[#8b95a7] hover:text-white',
              )}
            >
              {item === 'graf' ? 'Graf' : 'Arbre'}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1" aria-label="Veure com un rol">
          <span className="mr-1 text-mini font-semibold tracking-wide text-[#8b95a7] uppercase">Rol</span>
          <RoleChip active={role === null} onClick={() => setRole(null)}>Tots</RoleChip>
          {ROLE_ORDER.map((key) => (
            <RoleChip key={key} active={role === key} onClick={() => setRole(role === key ? null : key)}>
              {ROLE_NAMES[key]}
            </RoleChip>
          ))}
        </div>
        <div className="relative ml-auto w-64">
          <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-[#8b95a7]" aria-hidden />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Cerca una funcionalitat"
            aria-label="Cerca una funcionalitat"
            className="h-8 w-full rounded-control border border-[#2c3445] bg-[#0b0e15] pr-2 pl-8 text-small text-white placeholder:text-[#6b7588]"
          />
          {matches.length > 0 && (
            <ul className="absolute top-9 right-0 left-0 z-20 overflow-hidden rounded-control border border-[#2c3445] bg-[#161b26] shadow-xl">
              {matches.map((node) => (
                <li key={node.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(node.id)
                      setQuery('')
                      setHidden((current) => {
                        const next = new Set(current)
                        next.delete(node.community)
                        return next
                      })
                    }}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-small text-[#d5dbe5] hover:bg-[#222938]"
                  >
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: COLOR.get(node.community) }} />
                    <span className="truncate">{node.label}</span>
                    <span className="ml-auto shrink-0 text-mini text-[#6b7588]">{KIND_NAMES[node.kind]}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <button
          type="button"
          onClick={close}
          aria-label="Tancar el mapa"
          title="Tancar el mapa (Esc)"
          className="flex h-8 items-center gap-1.5 rounded-control border border-[#2c3445] px-2.5 text-small font-semibold text-[#c3cad6] hover:border-[#e15759] hover:bg-[#e15759]/15 hover:text-white"
        >
          <X className="size-4" aria-hidden /> Tancar
        </button>
      </div>

      <div className="flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1">
          {view === 'graf' ? (
            <Graph hidden={hidden} role={role} roles={roles} selected={selected} onSelect={setSelected} />
          ) : (
            <Tree hidden={hidden} role={role} roles={roles} selected={selected} onSelect={(id) => { setSelected(id); setView('graf') }} />
          )}
          {view === 'graf' && selected && <Detail id={selected} roles={roles} onSelect={setSelected} onClose={() => setSelected(null)} />}
        </div>

        <aside className="w-72 shrink-0 overflow-y-auto border-l px-5 py-4" style={{ background: PANEL, borderColor: '#262d3b' }}>
          <h2 className="mb-3 text-small font-bold tracking-[0.12em] text-[#c3cad6] uppercase">Comunitats</h2>
          <LegendRow
            checked={allOn}
            onChange={() => setHidden(allOn ? new Set(COMMUNITIES.map((c) => c.id)) : new Set())}
            label="Seleccionar-ho tot"
          />
          <ul className="mt-1">
            {COMMUNITIES.map((community) => (
              <li key={community.id}>
                <LegendRow
                  checked={!hidden.has(community.id)}
                  onChange={() => toggle(community.id)}
                  label={community.name}
                  color={community.color}
                  count={counts.get(community.id) ?? 0}
                />
              </li>
            ))}
          </ul>
          <h2 className="mt-6 mb-2 text-small font-bold tracking-[0.12em] text-[#c3cad6] uppercase">Elements</h2>
          <ul className="space-y-1.5 text-small text-[#aab3c2]">
            {(Object.keys(RADIUS) as MapNode['kind'][]).map((kind) => (
              <li key={kind} className="flex items-center gap-2.5">
                <span className="flex w-6 justify-center">
                  <span className="rounded-full bg-[#aab3c2]" style={{ width: RADIUS[kind] * 2, height: RADIUS[kind] * 2 }} />
                </span>
                {KIND_NAMES[kind]}
              </li>
            ))}
          </ul>
          <h2 className="mt-6 mb-2 text-small font-bold tracking-[0.12em] text-[#c3cad6] uppercase">Connexions</h2>
          <ul className="space-y-1.5 text-small text-[#aab3c2]">
            {(Object.keys(EDGE_NAMES) as EdgeKind[]).map((kind) => (
              <li key={kind} className="flex items-center gap-2.5">
                <svg width="24" height="6" aria-hidden>
                  <line x1="0" y1="3" x2="24" y2="3" stroke="#aab3c2" strokeWidth={kind === 'conte' ? 1.6 : 1} strokeDasharray={DASH[kind].join(' ')} />
                </svg>
                {EDGE_NAMES[kind]}
              </li>
            ))}
          </ul>
          <p className="mt-6 text-mini leading-relaxed text-[#6b7588]">
            Arrossega els punts, fes zoom amb la roda i clica un element per veure’n el detall i les connexions. El filtre de rol
            atenua el que aquell rol no veu.
          </p>
        </aside>
      </div>
    </div>
  )
}

const DASH: Record<EdgeKind, number[]> = { conte: [], acces: [5, 3], usa: [], enllac: [2, 3] }

function RoleChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'rounded-full border px-2.5 py-0.5 text-mini font-semibold',
        active ? 'border-[#f28e2b] bg-[#f28e2b]/15 text-[#ffc58a]' : 'border-[#2c3445] text-[#8b95a7] hover:text-white',
      )}
    >
      {children}
    </button>
  )
}

function LegendRow({ checked, onChange, label, color, count }: {
  checked: boolean
  onChange: () => void
  label: string
  color?: string
  count?: number
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 rounded-[6px] px-1 py-1.5 text-item text-[#d5dbe5] hover:bg-[#1e2431]">
      <input type="checkbox" checked={checked} onChange={onChange} className="size-4 accent-[#3b82f6]" />
      {color && <span className="size-3 shrink-0 rounded-full" style={{ background: color }} />}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count !== undefined && <span className="text-small text-[#6b7588]">{count}</span>}
    </label>
  )
}

interface GraphProps {
  hidden: Set<string>
  role: RoleKey | null
  roles: Map<string, RoleKey[]>
  selected: string | null
  onSelect: (id: string | null) => void
}

const neighboursOf = (id: string) => {
  const set = new Set<string>([id])
  for (const edge of EDGES) {
    if (edge.from === id) set.add(edge.to)
    if (edge.to === id) set.add(edge.from)
  }
  return set
}

function Graph({ hidden, role, roles, selected, onSelect }: GraphProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const props = useRef({ hidden, role, roles, selected })
  useEffect(() => {
    props.current = { hidden, role, roles, selected }
  }, [hidden, role, roles, selected])
  const api = useRef<{ focus: (id: string) => void; fit: () => void; wake: () => void } | null>(null)
  const [hover, setHover] = useState<{ node: SimNode; x: number; y: number } | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current!
    const ctx = canvas.getContext('2d')!
    // Posició inicial: cada comunitat al voltant d'un cercle, perquè s'agrupin de seguida.
    const centres = new Map(
      COMMUNITIES.map((c, i) => {
        const angle = (i / COMMUNITIES.length) * Math.PI * 2
        return [c.id, { x: Math.cos(angle) * 330, y: Math.sin(angle) * 260 }]
      }),
    )
    const nodes: SimNode[] = NODES.map((node, i) => {
      const c = centres.get(node.community)!
      const jitter = (i * 137.5 * Math.PI) / 180
      return { ...node, x: c.x + Math.cos(jitter) * (20 + (i % 7) * 9), y: c.y + Math.sin(jitter) * (20 + (i % 5) * 9), vx: 0, vy: 0, r: RADIUS[node.kind], fixed: false }
    })
    const byId = new Map(nodes.map((node) => [node.id, node]))
    const links = EDGES.map((edge) => ({ ...edge, a: byId.get(edge.from)!, b: byId.get(edge.to)! })).filter((l) => l.a && l.b)
    const degree = new Map<string, number>()
    for (const l of links) {
      degree.set(l.a.id, (degree.get(l.a.id) ?? 0) + 1)
      degree.set(l.b.id, (degree.get(l.b.id) ?? 0) + 1)
    }
    for (const node of nodes) if (node.kind === 'pantalla' || node.kind === 'rol') node.r += Math.min(4, (degree.get(node.id) ?? 0) / 6)

    let width = 0
    let height = 0
    let dpr = 1
    let scale = 0.9
    let tx = 0
    let ty = 0
    let alpha = 1
    let frame = 0
    let drag: { node: SimNode | null; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null = null
    let hovered: SimNode | null = null

    const visible = (node: SimNode) => !props.current.hidden.has(node.community)

    const tick = () => {
      const list = nodes.filter(visible)
      const comm = new Map<string, { x: number; y: number; n: number }>()
      for (const node of list) {
        const c = comm.get(node.community) ?? { x: 0, y: 0, n: 0 }
        c.x += node.x
        c.y += node.y
        c.n++
        comm.set(node.community, c)
      }
      for (let i = 0; i < list.length; i++) {
        const a = list[i]!
        for (let j = i + 1; j < list.length; j++) {
          const b = list[j]!
          let dx = b.x - a.x
          let dy = b.y - a.y
          let d2 = dx * dx + dy * dy
          if (d2 < 0.01) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d2 = 0.25 }
          if (d2 > 250000) continue
          const d = Math.sqrt(d2)
          const force = ((a.r + b.r) * 95 + 380) / d2
          const fx = (dx / d) * force * alpha
          const fy = (dy / d) * force * alpha
          a.vx -= fx; a.vy -= fy
          b.vx += fx; b.vy += fy
        }
      }
      for (const l of links) {
        if (!visible(l.a) || !visible(l.b)) continue
        const dx = l.b.x - l.a.x
        const dy = l.b.y - l.a.y
        const d = Math.sqrt(dx * dx + dy * dy) || 1
        const k = ((d - LENGTH[l.kind]) / d) * STRENGTH[l.kind] * alpha
        l.a.vx += dx * k; l.a.vy += dy * k
        l.b.vx -= dx * k; l.b.vy -= dy * k
      }
      for (const node of list) {
        const c = comm.get(node.community)!
        node.vx += (c.x / c.n - node.x) * 0.006 * alpha - node.x * 0.0018 * alpha
        node.vy += (c.y / c.n - node.y) * 0.006 * alpha - node.y * 0.0022 * alpha
        if (node.fixed) { node.vx = 0; node.vy = 0; continue }
        node.vx *= 0.82
        node.vy *= 0.82
        node.x += node.vx
        node.y += node.vy
      }
      alpha = Math.max(alpha * 0.992, 0)
    }

    const draw = () => {
      const { role: activeRole, roles: roleMap, selected: sel } = props.current
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.fillStyle = BG
      ctx.fillRect(0, 0, width, height)
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (width / 2 + tx), dpr * (height / 2 + ty))
      const focus = hovered ?? (sel ? byId.get(sel) ?? null : null)
      const near = focus ? neighboursOf(focus.id) : null
      const dimmed = (node: SimNode) =>
        (near !== null && !near.has(node.id)) || (activeRole !== null && !(roleMap.get(node.id) ?? []).includes(activeRole))

      for (const l of links) {
        if (!visible(l.a) || !visible(l.b)) continue
        const hot = focus !== null && (l.a === focus || l.b === focus)
        const faded = !hot && (dimmed(l.a) || dimmed(l.b) || focus !== null)
        ctx.strokeStyle = COLOR.get(l.a.community)!
        ctx.globalAlpha = hot ? 0.9 : faded ? 0.05 : l.kind === 'conte' ? 0.45 : 0.22
        ctx.lineWidth = (hot ? 1.6 : l.kind === 'conte' ? 1.1 : 0.7) / Math.sqrt(scale)
        ctx.setLineDash(DASH[l.kind].map((v) => v / scale))
        ctx.beginPath()
        ctx.moveTo(l.a.x, l.a.y)
        ctx.lineTo(l.b.x, l.b.y)
        ctx.stroke()
      }
      ctx.setLineDash([])
      for (const node of nodes) {
        if (!visible(node)) continue
        const dim = dimmed(node)
        ctx.globalAlpha = dim ? 0.13 : 1
        ctx.fillStyle = COLOR.get(node.community)!
        ctx.beginPath()
        ctx.arc(node.x, node.y, node.r, 0, Math.PI * 2)
        ctx.fill()
        if (node.kind === 'rol' || node.kind === 'pantalla' || node.id === sel) {
          ctx.lineWidth = (node.id === sel ? 2.5 : 1.2) / scale
          ctx.strokeStyle = node.id === sel ? '#ffffff' : 'rgba(255,255,255,0.55)'
          ctx.stroke()
        }
        if (node.kind === 'dada') {
          ctx.fillStyle = BG
          ctx.beginPath()
          ctx.arc(node.x, node.y, node.r * 0.4, 0, Math.PI * 2)
          ctx.fill()
        }
      }
      // Etiquetes: rols i pantalles sempre; la resta en apropar-se o en destacar-les.
      ctx.textAlign = 'center'
      ctx.textBaseline = 'top'
      for (const node of nodes) {
        if (!visible(node)) continue
        const important = node.kind === 'rol' || node.kind === 'pantalla'
        const show = important || scale > 1.5 || (near?.has(node.id) ?? false)
        if (!show || (dimmed(node) && !important)) continue
        const size = (important ? 12.5 : 11) / Math.max(scale, 0.75)
        ctx.font = `${important ? 600 : 400} ${size}px "Source Sans 3", system-ui, sans-serif`
        ctx.globalAlpha = dimmed(node) ? 0.25 : important ? 0.95 : 0.8
        ctx.fillStyle = '#e6ebf2'
        ctx.lineWidth = 3 / scale
        ctx.strokeStyle = BG
        ctx.strokeText(node.label, node.x, node.y + node.r + 3 / scale)
        ctx.fillText(node.label, node.x, node.y + node.r + 3 / scale)
      }
      ctx.globalAlpha = 1
    }

    const loop = () => {
      if (alpha > 0.004) tick()
      draw()
      frame = requestAnimationFrame(loop)
    }

    const resize = () => {
      const rect = canvas.parentElement!.getBoundingClientRect()
      width = rect.width
      height = rect.height
      dpr = window.devicePixelRatio || 1
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      canvas.style.width = `${width}px`
      canvas.style.height = `${height}px`
    }
    const observer = new ResizeObserver(resize)
    observer.observe(canvas.parentElement!)
    resize()

    const toWorld = (event: { clientX: number; clientY: number }) => {
      const rect = canvas.getBoundingClientRect()
      return {
        x: (event.clientX - rect.left - width / 2 - tx) / scale,
        y: (event.clientY - rect.top - height / 2 - ty) / scale,
      }
    }
    const pick = (event: { clientX: number; clientY: number }) => {
      const p = toWorld(event)
      let best: SimNode | null = null
      let bestD = Infinity
      for (const node of nodes) {
        if (!visible(node)) continue
        const d = Math.hypot(node.x - p.x, node.y - p.y)
        if (d < node.r + 5 / scale && d < bestD) { best = node; bestD = d }
      }
      return best
    }

    const onDown = (event: PointerEvent) => {
      canvas.setPointerCapture(event.pointerId)
      const node = pick(event)
      drag = { node, sx: event.clientX, sy: event.clientY, ox: tx, oy: ty, moved: false }
      if (node) node.fixed = true
    }
    const onMove = (event: PointerEvent) => {
      if (drag) {
        if (Math.hypot(event.clientX - drag.sx, event.clientY - drag.sy) > 3) drag.moved = true
        if (drag.node) {
          const p = toWorld(event)
          drag.node.x = p.x
          drag.node.y = p.y
          alpha = Math.max(alpha, 0.25)
        } else {
          tx = drag.ox + event.clientX - drag.sx
          ty = drag.oy + event.clientY - drag.sy
        }
        return
      }
      const node = pick(event)
      if (node !== hovered) {
        hovered = node
        canvas.style.cursor = node ? 'pointer' : 'grab'
      }
      const rect = canvas.getBoundingClientRect()
      setHover(node ? { node, x: event.clientX - rect.left, y: event.clientY - rect.top } : null)
    }
    const onUp = () => {
      if (!drag) return
      if (drag.node) {
        drag.node.fixed = false
        if (!drag.moved) onSelect(drag.node.id)
      } else if (!drag.moved) {
        onSelect(null)
      }
      drag = null
    }
    const onLeave = () => {
      hovered = null
      setHover(null)
    }
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const rect = canvas.getBoundingClientRect()
      const mx = event.clientX - rect.left - width / 2
      const my = event.clientY - rect.top - height / 2
      const next = Math.min(4, Math.max(0.3, scale * Math.exp(-event.deltaY * 0.0015)))
      tx = mx - ((mx - tx) * next) / scale
      ty = my - ((my - ty) * next) / scale
      scale = next
    }
    canvas.addEventListener('pointerdown', onDown)
    canvas.addEventListener('pointermove', onMove)
    canvas.addEventListener('pointerup', onUp)
    canvas.addEventListener('pointerleave', onLeave)
    canvas.addEventListener('wheel', onWheel, { passive: false })

    api.current = {
      focus: (id) => {
        const node = byId.get(id)
        if (!node) return
        scale = Math.max(scale, 1.4)
        tx = -node.x * scale
        ty = -node.y * scale
      },
      fit: () => {
        const list = nodes.filter(visible)
        if (!list.length) return
        const xs = list.map((node) => node.x)
        const ys = list.map((node) => node.y)
        const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys)
        scale = Math.min(2, Math.max(0.3, Math.min(width / (maxX - minX + 120), height / (maxY - minY + 120))))
        tx = -((minX + maxX) / 2) * scale
        ty = -((minY + maxY) / 2) * scale
      },
      wake: () => { alpha = Math.max(alpha, 0.5) },
    }
    // Ajusta la vista quan el graf s'ha assentat una mica.
    for (let i = 0; i < 260; i++) tick()
    api.current.fit()
    frame = requestAnimationFrame(loop)

    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointerleave', onLeave)
      canvas.removeEventListener('wheel', onWheel)
    }
  }, [onSelect])

  useEffect(() => { api.current?.wake() }, [hidden])
  useEffect(() => { if (selected) api.current?.focus(selected) }, [selected])

  return (
    <div className="absolute inset-0">
      <canvas ref={canvasRef} className="block cursor-grab touch-none" aria-label="Graf de funcionalitats" />
      <button
        type="button"
        onClick={() => api.current?.fit()}
        className="absolute top-3 left-3 flex items-center gap-1.5 rounded-control border border-[#2c3445] bg-[#161b26]/90 px-2.5 py-1 text-small text-[#c3cad6] hover:text-white"
      >
        <Crosshair className="size-3.5" aria-hidden /> Centrar
      </button>
      {hover && (
        <div
          className="pointer-events-none absolute z-10 max-w-64 rounded-control border border-[#2c3445] bg-[#0b0e15]/95 px-3 py-2 shadow-xl"
          style={{ left: hover.x + 14, top: hover.y + 14 }}
        >
          <p className="flex items-center gap-1.5 text-small font-semibold text-white">
            <span className="size-2.5 rounded-full" style={{ background: COLOR.get(hover.node.community) }} />
            {hover.node.label}
          </p>
          <p className="mt-0.5 text-mini text-[#8b95a7]">{KIND_NAMES[hover.node.kind]}</p>
          <p className="mt-1 text-mini leading-snug text-[#c3cad6]">{hover.node.detail}</p>
        </div>
      )}
    </div>
  )
}

function Detail({ id, roles, onSelect, onClose }: {
  id: string
  roles: Map<string, RoleKey[]>
  onSelect: (id: string) => void
  onClose: () => void
}) {
  const can = useCan()
  const { user } = useSession()
  const node = NODES.find((item) => item.id === id)
  if (!node) return null
  const community = COMMUNITIES.find((c) => c.id === node.community)!
  const links = EDGES.filter((edge) => edge.from === id || edge.to === id).map((edge) => {
    const otherId = edge.from === id ? edge.to : edge.from
    return { edge, other: NODES.find((item) => item.id === otherId)!, outgoing: edge.from === id }
  })
  const nodeRoles = roles.get(id) ?? []
  const viewOf = node.route ? VIEW_OF[node.route] : undefined
  const canOpen = node.route && node.route !== '/mapa' && node.route !== '/entrar' && (viewOf ? can(`view:${viewOf}`) : false)
  return (
    <div className="absolute bottom-4 left-4 z-10 flex max-h-[70%] w-96 flex-col overflow-hidden rounded-panel border border-[#2c3445] bg-[#161b26]/97 shadow-2xl">
      <div className="flex items-start gap-3 border-b border-[#262d3b] px-4 py-3">
        <span className="mt-1.5 size-3 shrink-0 rounded-full" style={{ background: community.color }} />
        <div className="min-w-0 flex-1">
          <p className="text-item font-semibold text-white">{node.label}</p>
          <p className="text-mini text-[#8b95a7]">{KIND_NAMES[node.kind]} · {community.name}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Tancar el detall" className="text-[#8b95a7] hover:text-white">
          <X className="size-4" />
        </button>
      </div>
      <div className="overflow-y-auto px-4 py-3">
        <p className="text-small leading-relaxed text-[#d5dbe5]">{node.detail}</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {nodeRoles.length === 0 ? (
            <span className="rounded-full border border-[#2c3445] px-2 py-0.5 text-mini text-[#8b95a7]">Cap rol actual hi entra</span>
          ) : (
            ROLE_ORDER.filter((key) => nodeRoles.includes(key)).map((key) => (
              <span key={key} className="rounded-full border border-[#f28e2b]/50 bg-[#f28e2b]/10 px-2 py-0.5 text-mini text-[#ffc58a]">
                {ROLE_NAMES[key]}
              </span>
            ))
          )}
        </div>
        {node.route && (
          <div className="mt-3 flex items-center gap-2 text-mini text-[#8b95a7]">
            <span className="font-mono">#{node.route}</span>
            {canOpen && (
              <Link to={node.route} className="ml-auto inline-flex items-center gap-1 font-semibold text-[#7fc4ff] hover:text-white">
                Obrir la pantalla <ExternalLink className="size-3.5" aria-hidden />
              </Link>
            )}
            {!canOpen && viewOf && <span className="ml-auto">El rol {user.display_name} no hi té accés</span>}
          </div>
        )}
        <p className="mt-4 mb-1.5 text-mini font-bold tracking-wide text-[#8b95a7] uppercase">Connexions ({links.length})</p>
        <ul className="space-y-0.5">
          {links.map(({ edge, other, outgoing }, index) => (
            <li key={`${edge.from}-${edge.to}-${edge.kind}-${index}`}>
              <button
                type="button"
                onClick={() => onSelect(other.id)}
                className="flex w-full items-center gap-2 rounded-[6px] px-1.5 py-1 text-left text-small text-[#c3cad6] hover:bg-[#222938]"
              >
                <span className="w-24 shrink-0 text-mini text-[#6b7588]">
                  {outgoing ? EDGE_NAMES[edge.kind] : `${EDGE_NAMES[edge.kind]} ←`}
                </span>
                <span className="size-2 shrink-0 rounded-full" style={{ background: COLOR.get(other.community) }} />
                <span className="truncate">{other.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

/** Vista d'arbre: comunitat → pantalla → funcionalitats (segons les relacions «conté»). */
function Tree({ hidden, role, roles, selected, onSelect }: GraphProps & { onSelect: (id: string) => void }) {
  const children = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const edge of EDGES) {
      if (edge.kind !== 'conte') continue
      const from = NODES.find((node) => node.id === edge.from)
      const to = NODES.find((node) => node.id === edge.to)
      if (!from || !to || from.community !== to.community) continue
      map.set(edge.from, [...(map.get(edge.from) ?? []), edge.to])
    }
    return map
  }, [])
  const hasParent = useMemo(() => new Set([...children.values()].flat()), [children])
  const byId = useMemo(() => new Map(NODES.map((node) => [node.id, node])), [])
  const dim = (id: string) => role !== null && !(roles.get(id) ?? []).includes(role)

  const Item = ({ id, depth, seen }: { id: string; depth: number; seen: Set<string> }) => {
    const node = byId.get(id)!
    const kids = (children.get(id) ?? []).filter((kid) => !seen.has(kid))
    const nextSeen = new Set([...seen, id])
    return (
      <li>
        <button
          type="button"
          onClick={() => onSelect(id)}
          className={cn(
            'flex w-full items-center gap-2 rounded-[6px] py-1 pr-2 text-left hover:bg-[#1e2431]',
            selected === id && 'bg-[#222938]',
            dim(id) && 'opacity-35',
          )}
          style={{ paddingLeft: 8 + depth * 18 }}
        >
          {kids.length > 0 ? <ChevronRight className="size-3.5 rotate-90 text-[#6b7588]" aria-hidden /> : <span className="w-3.5" />}
          <span
            className="shrink-0 rounded-full"
            style={{ background: COLOR.get(node.community), width: RADIUS[node.kind] * 1.6, height: RADIUS[node.kind] * 1.6 }}
          />
          <span className={cn('text-small', node.kind === 'pantalla' || node.kind === 'rol' ? 'font-semibold text-white' : 'text-[#c3cad6]')}>
            {node.label}
          </span>
          <span className="truncate text-mini text-[#6b7588]">— {node.detail}</span>
          {node.route && <span className="ml-auto shrink-0 font-mono text-mini text-[#6b7588]">#{node.route}</span>}
        </button>
        {kids.length > 0 && (
          <ul>
            {kids.map((kid) => <Item key={kid} id={kid} depth={depth + 1} seen={nextSeen} />)}
          </ul>
        )}
      </li>
    )
  }

  return (
    <div className="absolute inset-0 overflow-y-auto px-6 py-4">
      {COMMUNITIES.filter((c) => !hidden.has(c.id)).map((community) => {
        const roots = NODES.filter((node) => node.community === community.id && !hasParent.has(node.id))
        return (
          <details key={community.id} open className="mb-3 rounded-panel border border-[#262d3b] bg-[#141924]">
            <summary className="flex cursor-pointer items-center gap-2.5 px-4 py-2.5 text-item font-semibold text-white">
              <span className="size-3 rounded-full" style={{ background: community.color }} />
              {community.name}
              <span className="text-small font-normal text-[#6b7588]">{NODES.filter((node) => node.community === community.id).length}</span>
            </summary>
            <ul className="px-2 pb-2">
              {roots.map((root) => <Item key={root.id} id={root.id} depth={0} seen={new Set()} />)}
            </ul>
          </details>
        )
      })}
    </div>
  )
}
