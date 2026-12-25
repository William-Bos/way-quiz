import { useMemo } from 'react'

const CORES = ['#FFC91F', '#E8216F', '#2F5BFF', '#FF7A1F', '#FFFFFF']

/** Quadradinhos de QR caindo. */
export function Confete() {
  const pecas = useMemo(() => Array.from({ length: 44 }, (_, i) => ({
    cor: CORES[i % CORES.length], x: Math.random() * 100, lado: 8 + Math.random() * 12,
    atraso: Math.random() * 500, giro: 200 + Math.random() * 500, tempo: 1700 + Math.random() * 1400,
  })), [])
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-10 overflow-hidden motion-reduce:hidden">
      {pecas.map((p, i) => (
        <span key={i} className="absolute -top-6 rounded-[3px]" style={{ left: `${p.x}%`, width: p.lado, height: p.lado, background: p.cor }}
          ref={(el) => {
            el?.animate(
              [{ transform: 'none' }, { transform: `translateY(110vh) rotate(${p.giro}deg)` }],
              { duration: p.tempo, delay: p.atraso, easing: 'cubic-bezier(.3,.2,.7,1)', fill: 'forwards' })
          }} />
      ))}
    </div>
  )
}
