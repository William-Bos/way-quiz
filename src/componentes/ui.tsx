import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { CORES, type Colocacao, type Cor } from '../../comum/tipos.ts'

export const LETRAS = ['A', 'B', 'C', 'D']
export type CorTecla = Cor | 'tinta' | 'branco'
type Humor = 'feliz' | 'triste' | 'neutro' | 'uau'

const BOCAS: Record<Humor, string> = {
  feliz: 'M30 66c8 20 52 20 60 0',
  triste: 'M34 82c8-16 44-16 52 0',
  neutro: 'M40 74h40',
  uau: 'M52 76a8 9 0 1 0 16 0a8 9 0 1 0 -16 0',
}

/** Mascote: os cantos de um QR code fazem os olhos. */
export function Way({ humor = 'feliz', className = '' }: { humor?: Humor; className?: string }) {
  return (
    <svg viewBox="0 0 120 100" className={className} aria-hidden="true" fill="none" stroke="currentColor">
      <g className="origin-[60px_30px] animate-piscar">
        <rect x="14" y="10" width="38" height="38" rx="10" strokeWidth="8" />
        <rect x="68" y="10" width="38" height="38" rx="10" strokeWidth="8" />
        <rect x="26" y="22" width="14" height="14" rx="4" fill="currentColor" stroke="none" />
        <rect x="80" y="22" width="14" height="14" rx="4" fill="currentColor" stroke="none" />
      </g>
      <path d={BOCAS[humor]} strokeWidth="9" strokeLinecap="round" />
    </svg>
  )
}

interface PropsBotao extends ButtonHTMLAttributes<HTMLButtonElement> {
  cor?: CorTecla
  tamanho?: 'p' | 'm' | 'g'
}
const TAMANHOS = { p: 'px-3.5 py-1.5 text-sm rounded-xl', m: 'px-5 py-2.5 text-base rounded-2xl', g: 'px-6 py-4 text-lg rounded-3xl' }

export function Botao({ cor = 'azul', tamanho = 'm', className = '', ...resto }: PropsBotao) {
  return (
    <button type="button" {...resto}
      className={`tecla cor-${cor} inline-flex items-center justify-center gap-2 font-bold disabled:opacity-50 ${TAMANHOS[tamanho]} ${className}`} />
  )
}

export function Aviso({ children }: { children: ReactNode }) {
  return <p role="alert" className="rounded-xl bg-white px-4 py-3 font-semibold text-erro">{children}</p>
}

export function Carregando({ erro, aoTentar }: { erro?: string; aoTentar?: () => void }) {
  if (!erro) return <p role="status" className="p-10 text-center font-semibold opacity-70">Carregando…</p>
  return (
    <div className="mx-auto grid max-w-sm justify-items-center gap-4 p-10 text-center">
      <Way humor="triste" className="w-24" />
      <p className="text-lg font-semibold">{erro}</p>
      {aoTentar && <Botao cor="tinta" onClick={aoTentar}>Tentar de novo</Botao>}
    </div>
  )
}

const NOMES_COR: Record<Cor, string> = {
  amarelo: 'Amarelo', rosa: 'Rosa', azul: 'Azul', verde: 'Verde', laranja: 'Laranja', roxo: 'Roxo',
}

export function EscolherCor({ valor, aoMudar, rotulo }: { valor: Cor; aoMudar: (cor: Cor) => void; rotulo: string }) {
  return (
    <fieldset>
      <legend className="mb-2 font-bold">{rotulo}</legend>
      <div className="grid max-w-80 grid-cols-6 gap-2.5">
        {CORES.map((cor) => (
          <label key={cor} title={NOMES_COR[cor]}
            className={`cor-${cor} pinta grid aspect-square place-items-center rounded-xl outline-offset-3 has-checked:outline-4 has-checked:outline-tinta has-focus-visible:outline-4 has-focus-visible:outline-azul`}>
            <input type="radio" name={rotulo} className="sr-only" checked={valor === cor} onChange={() => aoMudar(cor)}
              aria-label={NOMES_COR[cor]} />
            {valor === cor && <Way className="w-7" />}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

export const tempoCurto = (s: number) => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`)

export function Ranking({ linhas, limite = Infinity }: { linhas: Colocacao[]; limite?: number }) {
  const mostradas = linhas.filter((l) => l.posicao <= limite || l.voce)
  return (
    <ol className="grid gap-2">
      {mostradas.map((l) => (
        <li key={l.posicao} className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 ${l.voce ? 'bg-tinta text-white' : 'bg-white text-tinta'}`}>
          <span className="w-7 text-center font-titulo text-lg">{l.posicao}</span>
          <span className={`cor-${l.cor} pinta grid size-10 shrink-0 place-items-center rounded-xl`}><Way className="w-7" /></span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-bold">{l.apelido}{l.voce && ' (você)'}</span>
            <span className="block text-sm opacity-75">
              {l.acertos} {l.acertos === 1 ? 'acerto' : 'acertos'} em {tempoCurto(l.segundos)}
            </span>
          </span>
          <span className="font-titulo text-lg tabular-nums">{l.pontos}</span>
        </li>
      ))}
    </ol>
  )
}
