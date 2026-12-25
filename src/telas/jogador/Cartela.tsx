import type { CasaCartela, QuizJogador } from '../../../comum/tipos.ts'
import { useBusca } from '../../api.ts'
import { Botao, Carregando, Ranking, Way } from '../../componentes/ui.tsx'
import { Voltar } from '../../componentes/Voltar.tsx'
import { ir } from '../../rota.ts'

const NOME_ESTADO = { escondida: 'ainda não encontrada', liberada: 'pronta para responder', acertou: 'você acertou', errou: 'você errou' }

function Casa({ casa }: { casa: CasaCartela }) {
  const rotulo = `Pergunta ${casa.numero}: ${NOME_ESTADO[casa.estado]}`
  if (casa.estado === 'escondida')
    return (
      <div aria-label={rotulo} role="img" className="grid aspect-square place-items-center rounded-3xl border-4 border-dashed border-current opacity-60">
        <span className="font-titulo text-3xl">{casa.numero}</span>
      </div>
    )
  const cor = { liberada: 'amarelo', acertou: 'verde', errou: 'tinta' }[casa.estado]
  return (
    <button type="button" aria-label={rotulo} onClick={() => ir(`/pergunta/${casa.codigo}`)}
      className={`tecla cor-${cor} grid aspect-square place-items-center content-center gap-1 rounded-3xl ring-4 ring-white`}>
      <Way humor={casa.estado === 'acertou' ? 'feliz' : casa.estado === 'errou' ? 'triste' : 'uau'} className="w-14" />
      <span className="font-bold">{casa.estado === 'acertou' ? `+${casa.pontos}` : casa.estado === 'errou' ? 'Errou' : 'Abrir'}</span>
    </button>
  )
}

export function Cartela({ codigo }: { codigo: string }) {
  const { dados: quiz, erro, buscar } = useBusca<QuizJogador>(`/quiz/${codigo}`, 6000)
  if (!quiz) return <div className="grid min-h-dvh place-items-center bg-amarelo"><Carregando erro={erro} aoTentar={() => buscar()} /></div>

  const seguinte = quiz.casas.find((c) => c.estado === 'liberada')
  const faltam = quiz.casas.filter((c) => c.estado === 'escondida' || c.estado === 'liberada').length
  const pistas = quiz.casas.filter((c) => c.dica)
  const eu = quiz.ranking.find((l) => l.voce)
  const aberto = quiz.situacao === 'aberto'

  return (
    <main className={`cor-${quiz.cor} pinta min-h-dvh`}>
      <div className="mx-auto max-w-md px-5 pt-5 pb-12">
        <Voltar para="/">Início</Voltar>
        <h1 className="mt-3 font-titulo text-[1.75rem] leading-tight">{quiz.titulo}</h1>
        {quiz.descricao && <p className="mt-2 text-lg font-medium">{quiz.descricao}</p>}

        <p className="mt-5 flex items-baseline gap-2">
          <span className="font-titulo text-5xl tabular-nums">{quiz.pontos}</span>
          <span className="text-lg font-semibold">de {quiz.pontosPossiveis} pontos</span>
        </p>

        <div className="mt-5 grid grid-cols-3 gap-4">{quiz.casas.map((c) => <Casa key={c.numero} casa={c} />)}</div>

        <div className="mt-7">
          {!faltam ? (
            <div className="animate-entrar rounded-[2rem] bg-white p-5 text-center text-tinta">
              <p className="font-titulo text-2xl">Você completou!</p>
              {eu && <p className="mt-1 text-lg font-medium">Está em {eu.posicao}º lugar entre {quiz.ranking.length}.</p>}
            </div>
          ) : !aberto ? (
            <p className="rounded-[2rem] bg-white p-5 text-center text-lg font-bold text-tinta">Este quiz foi encerrado.</p>
          ) : quiz.modo === 'caca' ? (
            <Botao cor="branco" tamanho="g" className="w-full" onClick={() => ir('/escanear')}>
              {faltam === 1 ? 'Escanear o último QR' : 'Escanear o próximo QR'}
            </Botao>
          ) : seguinte && (
            <Botao cor="branco" tamanho="g" className="w-full" onClick={() => ir(`/pergunta/${seguinte.codigo}`)}>
              {seguinte.numero === 1 ? 'Começar' : `Ir para a pergunta ${seguinte.numero}`}
            </Botao>
          )}
        </div>

        {aberto && pistas.length > 0 && (
          <section className="mt-9">
            <h2 className="mb-3 font-titulo text-xl">Pistas</h2>
            <ul className="grid gap-2">
              {pistas.map((c) => (
                <li key={c.numero} className="flex items-center gap-3 rounded-2xl bg-white px-3 py-2.5 font-semibold text-tinta">
                  <span className="w-7 text-center font-titulo">{c.numero}</span>{c.dica}
                </li>
              ))}
            </ul>
          </section>
        )}

        {quiz.ranking.length > 0 && (
          <section className="mt-9">
            <h2 className="mb-3 font-titulo text-xl">Ranking</h2>
            <Ranking linhas={quiz.ranking} limite={10} />
          </section>
        )}
      </div>
    </main>
  )
}
