import { useCallback, useEffect, useRef, useState } from 'react'
import { CORES, type PerguntaJogador, type ResultadoResposta } from '../../../comum/tipos.ts'
import { api } from '../../api.ts'
import { Confete } from '../../componentes/Confete.tsx'
import { Opcoes } from '../../componentes/Opcoes.tsx'
import { Aviso, Botao, Carregando, Way } from '../../componentes/ui.tsx'
import { Voltar } from '../../componentes/Voltar.tsx'
import { som } from '../../efeitos.ts'
import { ir } from '../../rota.ts'

function Relogio({ total, restaMs, aoAcabar }: { total: number; restaMs: number; aoAcabar: () => void }) {
  const [falta, setFalta] = useState(restaMs)
  const acabar = useRef(aoAcabar)
  useEffect(() => { acabar.current = aoAcabar })
  useEffect(() => {
    const fim = performance.now() + restaMs
    const relogio = setInterval(() => {
      const agora = Math.max(0, fim - performance.now())
      setFalta(agora)
      if (!agora) { clearInterval(relogio); acabar.current() }
    }, 100)
    return () => clearInterval(relogio)
  }, [restaMs])
  const segundos = Math.ceil(falta / 1000)
  return (
    <div className="flex items-center gap-3" role="timer" aria-label={`${segundos} segundos restantes`}>
      <div className="h-4 flex-1 overflow-hidden rounded-full bg-black/25">
        <div className="h-full origin-left rounded-full bg-white" style={{ transform: `scaleX(${falta / (total * 1000)})` }} />
      </div>
      <span className={`w-9 text-right font-titulo text-xl tabular-nums ${segundos <= 5 ? 'animate-pular' : ''}`} key={segundos <= 5 ? segundos : 'ok'}>{segundos}</span>
    </div>
  )
}

export function Pergunta({ codigo }: { codigo: string }) {
  const [pergunta, setPergunta] = useState<PerguntaJogador | null>(null)
  const [resultado, setResultado] = useState<ResultadoResposta | null>(null)
  const [escolhida, setEscolhida] = useState<number | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [agorinha, setAgorinha] = useState(false)
  const [erro, setErro] = useState('')

  const abrir = useCallback(async () => {
    setErro('')
    try {
      const p = await api<PerguntaJogador>('POST', `/pergunta/${codigo}/abrir`)
      setPergunta(p)
      setResultado(p.resultado)
    } catch (e) {
      setErro((e as Error).message)
    }
  }, [codigo])
  useEffect(() => { void abrir() }, [abrir])

  if (!pergunta) return <div className="grid min-h-dvh place-items-center bg-amarelo"><Carregando erro={erro} aoTentar={abrir} /></div>

  const responder = async (escolha: number | null) => {
    if (enviando || resultado) return
    setEnviando(true)
    setEscolhida(escolha)
    setErro('')
    try {
      const r = await api<ResultadoResposta>('POST', `/pergunta/${codigo}/responder`, { escolha })
      setAgorinha(true)
      setResultado(r)
      if (r.acertou) som.acertou()
      else som.errou()
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (e) {
      setErro((e as Error).message)
    } finally {
      setEnviando(false)
    }
  }

  const { quiz } = pergunta
  // Verde fica reservado para o acerto.
  const cores = CORES.filter((c) => c !== 'verde')
  const cor = resultado ? (resultado.acertou ? 'verde' : 'tinta') : cores[pergunta.numero % cores.length]

  return (
    <main className={`cor-${cor} pinta min-h-dvh transition-colors duration-300`}>
      {agorinha && resultado?.acertou && <Confete />}
      <div className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pt-5 pb-8">
        <div className="flex items-center justify-between font-bold">
          <Voltar para={`/quiz/${quiz.codigo}`}>Cartela</Voltar>
          <span>{pergunta.numero} de {pergunta.total}</span>
        </div>

        {resultado ? (
          <div role="status" className="mt-5 flex items-center gap-4">
            <Way humor={resultado.acertou ? 'feliz' : 'triste'}
              className={`w-24 shrink-0 ${agorinha ? (resultado.acertou ? 'animate-pular' : 'animate-tremer') : ''}`} />
            <div>
              <p className="font-titulo text-3xl leading-tight">
                {resultado.acertou ? 'Acertou!' : resultado.escolha === null ? 'O tempo acabou' : 'Não foi dessa vez'}
              </p>
              <p className="text-lg font-semibold">{resultado.pontos ? `+${resultado.pontos} pontos` : 'Sem pontos aqui'}</p>
            </div>
          </div>
        ) : (
          <div className="mt-5">
            {pergunta.restaMs !== null &&
              <Relogio total={pergunta.tempo} restaMs={pergunta.restaMs} aoAcabar={() => void responder(null)} />}
          </div>
        )}

        <h1 className={`${resultado ? 'mt-6 text-xl' : 'my-8 flex-1 content-center text-[1.7rem]'} font-titulo leading-snug`}>{pergunta.enunciado}</h1>
        {!resultado && <p className="mb-3 font-bold">Vale {pergunta.pontos} pontos</p>}
        <div className={resultado ? 'mt-5' : ''}>
          <Opcoes opcoes={pergunta.opcoes} escolhida={escolhida} resultado={resultado} travado={enviando} aoEscolher={responder} />
        </div>
        {erro && <div className="mt-4"><Aviso>{erro}</Aviso></div>}

        {resultado && (
          <>
            {resultado.explicacao && <p className="mt-6 text-lg font-medium text-pretty">{resultado.explicacao}</p>}
            <Botao cor="amarelo" tamanho="g" className="mt-7 w-full" onClick={() => ir(`/quiz/${quiz.codigo}`)}>
              {pergunta.numero < pergunta.total || quiz.modo === 'caca' ? 'Continuar' : 'Ver resultado'}
            </Botao>
          </>
        )}
      </div>
    </main>
  )
}
