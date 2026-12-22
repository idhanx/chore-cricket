import { useEffect, useRef } from 'react'
import { rng } from './sim'

export interface BallSpec { id: number; label: string; icon: string; mine: boolean; ms: number; ok?: boolean; who: number; piled: boolean }
interface Props {
  ball: BallSpec | null
  windowMs: number
  peace: number
  day: number
  days: number
  mates: { name: string; color: string }[]
  onDone: (r: 'hit' | 'miss' | 'auto') => void
  swingRef: React.MutableRefObject<(() => void) | null>
}

const W = 480, H = 560
const FIELD: Record<number, [number, number]> = { 1: [70, 345], 2: [410, 345], 3: [335, 255] }
const CROWD = (() => {
  const r = rng(7)
  const cols = ['#e8b04a', '#6bbf59', '#d9774a', '#8a6bbf', '#4aa3d9', '#c9c24a']
  return Array.from({ length: 70 }, () => ({ x: r() * W, y: 138 + r() * 40, c: cols[Math.floor(r() * cols.length)], s: 7 + r() * 5 }))
})()

function creature(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string, look = 0) {
  ctx.fillStyle = color
  ctx.beginPath(); ctx.ellipse(x, y, s, s * 1.15, 0, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = color; ctx.lineWidth = Math.max(1, s / 8)
  ctx.beginPath(); ctx.moveTo(x - s * 0.4, y - s); ctx.lineTo(x - s * 0.8, y - s * 1.7); ctx.moveTo(x + s * 0.4, y - s); ctx.lineTo(x + s * 0.8, y - s * 1.7); ctx.stroke()
  ctx.fillStyle = '#fff'
  ctx.beginPath(); ctx.arc(x + s * 0.15, y - s * 0.25, s * 0.42, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = '#222'
  ctx.beginPath(); ctx.arc(x + s * 0.15 + look * s * 0.12, y - s * 0.2, s * 0.2, 0, Math.PI * 2); ctx.fill()
}

export default function Pitch({ ball, windowMs, peace, day, days, mates, onDone, swingRef }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const st = useRef({ start: 0, swingAt: 0, resolved: 0, result: '' as '' | 'hit' | 'miss' | 'auto', quality: '', called: false, ball: null as BallSpec | null })
  const props = useRef({ windowMs, peace, day, days, mates, onDone })
  props.current = { windowMs, peace, day, days, mates, onDone }

  useEffect(() => {
    st.current = { start: performance.now(), swingAt: 0, resolved: 0, result: '', quality: '', called: false, ball }
  }, [ball])

  useEffect(() => {
    swingRef.current = () => { const s = st.current; if (s.ball?.mine && !s.swingAt) s.swingAt = performance.now() }
    return () => { swingRef.current = null }
  }, [swingRef])

  useEffect(() => {
    const c = ref.current!
    const ctx = c.getContext('2d')!
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    c.width = W * dpr; c.height = H * dpr
    ctx.scale(dpr, dpr)
    let raf = 0
    const frame = (now: number) => {
      const s = st.current, P = props.current, b = s.ball
      // --- logic
      if (b && !s.called) {
        if (b.mine) {
          const arrive = s.start + b.ms
          if (!s.resolved) {
            if (s.swingAt) {
              const dt = s.swingAt - arrive
              s.resolved = now
              if (Math.abs(dt) <= P.windowMs) { s.result = 'hit'; s.quality = Math.abs(dt) < P.windowMs / 3 ? 'PERFECT!' : 'DONE!' } else { s.result = 'miss'; s.quality = dt < 0 ? 'TOO EARLY' : 'TOO LATE' }
            } else if (now > arrive + P.windowMs) { s.resolved = now; s.result = 'miss'; s.quality = 'MISSED' }
          } else if (now - s.resolved > 650) { s.called = true; P.onDone(s.result as 'hit' | 'miss') }
        } else {
          if (!s.resolved && now - s.start > 800) { s.resolved = now; s.result = 'auto' }
          if (s.resolved && now - s.resolved > 650) { s.called = true; P.onDone('auto') }
        }
      }
      // --- draw
      const sky = ctx.createLinearGradient(0, 0, 0, 150); sky.addColorStop(0, '#6ec3f5'); sky.addColorStop(1, '#bfe6fb')
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, 150)
      ctx.fillStyle = '#fff'
      for (const [cx, cy] of [[70, 40], [400, 30]]) { ctx.beginPath(); ctx.ellipse(cx, cy, 38, 14, 0, 0, 7); ctx.ellipse(cx + 22, cy - 8, 24, 12, 0, 0, 7); ctx.fill() }
      ctx.fillStyle = '#f6d84a'; ctx.beginPath(); ctx.arc(120, 70, 12, 0, 7); ctx.fill()
      ctx.fillStyle = '#e9c24d'; ctx.fillRect(0, 128, W, 56)
      for (const p of CROWD) creature(ctx, p.x, p.y, p.s, p.c)
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 184, W, 4)
      const g = ctx.createLinearGradient(0, 188, 0, H); g.addColorStop(0, '#5fb04e'); g.addColorStop(1, '#3f8f3c')
      ctx.fillStyle = g; ctx.fillRect(0, 188, W, H - 188)
      for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.04)'; ctx.fillRect(0, 188 + i * 62, W, 31) }
      // pitch
      ctx.fillStyle = '#e3a76a'; ctx.beginPath(); ctx.moveTo(214, 205); ctx.lineTo(266, 205); ctx.lineTo(372, H - 30); ctx.lineTo(108, H - 30); ctx.closePath(); ctx.fill()
      ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 2
      ctx.beginPath(); ctx.moveTo(150, 505); ctx.lineTo(330, 505); ctx.moveTo(222, 232); ctx.lineTo(258, 232); ctx.stroke()
      // bowler stumps + bowler
      ctx.strokeStyle = '#f5ecd2'; ctx.lineWidth = 2
      for (const dx of [-5, 0, 5]) { ctx.beginPath(); ctx.moveTo(240 + dx, 214); ctx.lineTo(240 + dx, 226); ctx.stroke() }
      creature(ctx, 240, 246, 9, '#2e9d4f', 0)
      // fielders
      P.mates.forEach((m, i) => {
        if (i === 0) return
        const [fx, fy] = FIELD[i]
        creature(ctx, fx, fy, 15, m.color, i === 2 ? -1 : 1)
        ctx.fillStyle = '#fff'; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center'
        ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 3; ctx.strokeText(m.name, fx, fy + 30); ctx.fillText(m.name, fx, fy + 30)
      })
      // stumps (batter end)
      const lost = s.result === 'miss'
      ctx.strokeStyle = '#f5ecd2'; ctx.lineWidth = 3
      for (const dx of [-8, 0, 8]) { ctx.beginPath(); ctx.moveTo(240 + dx, 520); ctx.lineTo(240 + dx + (lost ? dx * 0.6 : 0), lost ? 538 : 496); ctx.stroke() }
      // batter
      const sw = s.swingAt ? Math.min(1, (now - s.swingAt) / 180) : 0
      creature(ctx, 262, 468, 24, '#2e9d4f', -1)
      const ang = (-1.2 + sw * 2.4)
      ctx.save(); ctx.translate(244, 478); ctx.rotate(ang)
      ctx.strokeStyle = '#c98a3b'; ctx.lineWidth = 8; ctx.lineCap = 'round'
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -52); ctx.stroke(); ctx.restore()
      ctx.fillStyle = '#fff'; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center'
      ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 3; ctx.strokeText('You', 262, 512); ctx.fillText('You', 262, 512)
      // ball
      if (b && !(s.called)) {
        let bx = 240, by = 230, br = 6
        if (b.mine) {
          const p = Math.min(1.25, (now - s.start) / b.ms)
          by = 232 + (468 - 232) * Math.pow(p, 1.4); bx = 240 + Math.sin(p * 3 + b.id) * 10 * (1 - Math.min(1, p)); br = 5 + 10 * Math.min(1, p)
          if (s.result === 'hit') { const q = Math.min(1, (now - s.resolved) / 650); bx += q * 80; by -= q * 240; br *= 1 - q * 0.5 }
          ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.setLineDash([5, 5]); ctx.lineWidth = 2
          ctx.beginPath(); ctx.arc(250, 470, 8 + P.windowMs / 8, 0, 7); ctx.stroke(); ctx.setLineDash([])
        } else {
          const q = Math.min(1, (now - s.start) / 800); const [fx, fy] = FIELD[b.who] ?? [240, 300]
          bx = 240 + (fx - 240) * q; by = 232 + (fy - 232) * q - 50 * Math.sin(Math.PI * q); br = 7
        }
        ctx.fillStyle = b.piled ? '#e4572e' : '#d12f2f'; ctx.beginPath(); ctx.arc(bx, by, br, 0, 7); ctx.fill()
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(bx, by, br * 0.7, 0.3, 2.2); ctx.stroke()
        ctx.font = `${16 + br}px system-ui`; ctx.textAlign = 'center'; ctx.fillText(b.icon, bx, by - br - 6)
      }
      // result banner
      if (b && s.resolved) {
        const msg = b.mine ? s.quality : b.ok ? `${P.mates[b.who].name} did ${b.label}` : `${P.mates[b.who].name} skipped ${b.label}`
        const good = b.mine ? s.result === 'hit' : b.ok
        ctx.font = '900 30px system-ui'; ctx.textAlign = 'center'
        ctx.lineWidth = 6; ctx.strokeStyle = '#1d1b19'; ctx.strokeText(msg, W / 2, 380)
        ctx.fillStyle = good ? '#7CFC8A' : '#ff7a59'; ctx.fillText(msg, W / 2, 380)
      }
      // scoreboard
      ctx.fillStyle = '#7a4a21'; ctx.fillRect(170, 4, 140, 58); ctx.strokeStyle = '#3d2410'; ctx.lineWidth = 3; ctx.strokeRect(170, 4, 140, 58)
      ctx.fillStyle = '#f3e3c1'; ctx.font = 'bold 11px system-ui'; ctx.textAlign = 'center'; ctx.fillText('ROOM PEACE', 240, 20)
      ctx.font = '900 28px system-ui'; ctx.fillStyle = P.peace > 50 ? '#9dff9d' : P.peace > 25 ? '#ffd966' : '#ff7a59'; ctx.fillText(String(Math.round(P.peace)), 240, 46)
      ctx.font = 'bold 11px system-ui'; ctx.fillStyle = '#f3e3c1'; ctx.fillText(`DAY ${P.day}/${P.days}`, 240, 58)
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [])

  return <canvas ref={ref} className="pitch" onPointerDown={() => swingRef.current?.()} aria-label="Cricket pitch" />
}
