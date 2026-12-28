'use client'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'

/**
 * Заставка при входе на сайт: маскот с моргающими глазами (canvas),
 * приветствие и три точки загрузки. Показывается один раз за визит
 * (флаг в sessionStorage, выставляется скриптом в <head>, чтобы при повторных
 * заходах заставка не мелькала). Закрывается после загрузки страницы:
 * минимум MIN_MS, максимум MAX_MS. В админке не показывается.
 */
const MIN_MS = 2350
const MAX_MS = 9000
const FADE_MS = 360

export function WelcomeScreen() {
  const pathname = usePathname()
  const ref = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  // React при гидрации снимает с <html> атрибут, который поставил скрипт в <head>,
  // поэтому флаг живёт в window, а атрибут возвращаем до первой отрисовки.
  useLayoutEffect(() => {
    if ((window as any).__fkWelcome) document.documentElement.setAttribute('data-welcome', '1')
  }, [])

  useEffect(() => {
    const el = ref.current
    const canvas = canvasRef.current
    if (!el || !canvas) return
    // Показ разрешён только если скрипт в <head> поставил флаг (один раз за визит)
    if (!(window as any).__fkWelcome) { el.remove(); return }
    ;(window as any).__fkWelcome = 0

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const c = canvas.getContext('2d')
    const img = new Image()
    const start = performance.now()
    let gone = false, last = -100, raf = 0

    if (c) {
      c.scale(2 / 3, 2 / 3)
      c.translate(185, 0)
    }
    const paint = () => c && c.drawImage(img, 0, 0, 1254, 1254)

    const frame = (now: number) => {
      if (gone || !c) return
      if (!reduce) raf = requestAnimationFrame(frame)
      if (now - last < 30) return
      last = now
      const t = (now - start) / 1000
      c.clearRect(-185, 0, 1485, 1254)
      paint()
      // Моргание: веки опускаются раз в 2,8 с
      const a = reduce ? 0 : Math.min(1, Math.max(0, 1.45 - Math.abs((t % 2.8) - 1.3) * 10))
      if (a) for (const x of [339, 778]) {
        c.save(); c.translate(x, 467); c.rotate(x < 500 ? -0.08 : 0.08)
        c.beginPath(); c.ellipse(0, 0, 111, 99, 0, 0, 7); c.clip()
        const y = -124 + 211 * a
        c.beginPath(); c.moveTo(-119, -125); c.lineTo(119, -125); c.lineTo(119, y - 22)
        c.quadraticCurveTo(0, y + 35, -119, y - 22); c.closePath()
        c.fillStyle = '#ffc19f'; c.fill(); c.lineWidth = 9; c.strokeStyle = '#411c20'; c.stroke(); c.restore()
      }
    }
    img.onload = () => { raf = requestAnimationFrame(frame) }
    img.src = '/welcome/mascot.webp'

    const close = () => {
      if (gone) return
      gone = true
      cancelAnimationFrame(raf)
      el.classList.add('welcome-out')
      document.documentElement.removeAttribute('data-welcome')
      setTimeout(() => el.remove(), FADE_MS)
    }
    const ready = () => setTimeout(close, Math.max(0, MIN_MS - (performance.now() - start)))
    if (document.readyState === 'complete') ready()
    else window.addEventListener('load', ready, { once: true })
    const hard = setTimeout(close, MAX_MS)
    // Тап или клавиша — закрыть сразу, но не раньше минимума
    const skip = () => { if (performance.now() - start > 900) close() }
    el.addEventListener('pointerdown', skip)
    window.addEventListener('keydown', skip)

    return () => {
      gone = true
      cancelAnimationFrame(raf)
      clearTimeout(hard)
      window.removeEventListener('load', ready)
      window.removeEventListener('keydown', skip)
    }
  }, [])

  if (pathname?.startsWith('/admin')) return null

  return (
    <div ref={ref} className="welcome" role="status" aria-live="polite" aria-label="Загрузка сайта">
      <figure className="welcome-fig">
        <canvas ref={canvasRef} width={990} height={836} />
        <i aria-hidden="true">✦</i><i aria-hidden="true">✦</i><i aria-hidden="true">♥</i>
      </figure>
      <p className="welcome-sub">Добро пожаловать в магазин</p>
      <div className="welcome-title">Fimushkin.uz</div>
      <div className="welcome-dots" aria-hidden="true"><b /><b /><b /></div>
    </div>
  )
}
