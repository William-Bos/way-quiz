import { lazy, Suspense, useEffect, useReducer } from 'react'
import { perfil } from './api.ts'
import { Carregando } from './componentes/ui.tsx'
import { ir, useRota } from './rota.ts'
import { AbrirCodigo } from './telas/jogador/AbrirCodigo.tsx'
import { Cartela } from './telas/jogador/Cartela.tsx'
import { Escanear } from './telas/jogador/Escanear.tsx'
import { Inicio } from './telas/jogador/Inicio.tsx'
import { Pergunta } from './telas/jogador/Pergunta.tsx'
import { Perfil } from './telas/jogador/Perfil.tsx'

// Quem joga não baixa a área do organizador.
const Admin = lazy(() => import('./telas/admin/Admin.tsx'))

export function App() {
  const rota = useRota()
  const [, redesenhar] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    window.addEventListener('way:saiu', redesenhar)
    return () => window.removeEventListener('way:saiu', redesenhar)
  }, [])

  const [, area, valor = ''] = rota.split('/')
  if (area === 'admin') return <Suspense fallback={<Carregando />}><Admin rota={rota} /></Suspense>
  if (area === 'escanear') return <Escanear />
  if (area === 'c') return <AbrirCodigo key={valor} codigo={valor} />
  if (area === 'perfil') return <Perfil aoSalvar={() => ir('/')} />
  if (area === 'quiz' || area === 'pergunta') {
    // Quem chega pelo QR escolhe o apelido e cai direto no quiz.
    if (!perfil.ler()) return <Perfil aoSalvar={redesenhar} />
    return area === 'quiz' ? <Cartela key={valor} codigo={valor} /> : <Pergunta key={valor} codigo={valor} />
  }
  return <Inicio />
}
