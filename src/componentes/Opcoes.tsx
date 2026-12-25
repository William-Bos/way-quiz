import type { ResultadoResposta } from '../../comum/tipos.ts'
import { LETRAS } from './ui.tsx'

const CORES_LETRA = ['cor-rosa', 'cor-azul', 'cor-amarelo', 'cor-verde']

interface Props {
  opcoes: string[]
  escolhida?: number | null
  resultado?: ResultadoResposta | null
  travado?: boolean
  aoEscolher?: (indice: number) => void
}

export function Opcoes({ opcoes, escolhida, resultado, travado, aoEscolher }: Props) {
  return (
    <div className="grid gap-3.5">
      {opcoes.map((opcao, i) => {
        const certa = resultado?.correta === i
        const errada = resultado?.escolha === i && !certa
        const apagada = resultado ? !certa && !errada : travado && escolhida !== i
        return (
          <button key={i} type="button" disabled={travado || !!resultado} onClick={() => aoEscolher?.(i)}
            className={`tecla cor-branco flex min-h-16 items-center gap-3.5 rounded-3xl p-2.5 pr-4 text-left text-lg leading-snug font-bold ${apagada ? 'opacity-55' : ''}`}>
            <span className={`${CORES_LETRA[i]} pinta grid size-11 shrink-0 place-items-center rounded-2xl font-titulo`}>{LETRAS[i]}</span>
            <span className="min-w-0 flex-1 wrap-break-word">{opcao || `Opção ${LETRAS[i]}`}</span>
            {certa && <span className="rounded-lg bg-verde px-2 py-1 text-sm text-white">Certa</span>}
            {errada && <span className="rounded-lg bg-erro px-2 py-1 text-sm text-white">Sua resposta</span>}
          </button>
        )
      })}
    </div>
  )
}
