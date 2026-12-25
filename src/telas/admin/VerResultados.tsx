import { useState } from 'react'
import type { QuizAdminCompleto, Resultados } from '../../../comum/tipos.ts'
import { api, useBusca } from '../../api.ts'
import { Aviso, Botao, Carregando, LETRAS, Ranking } from '../../componentes/ui.tsx'

export function VerResultados({ quiz, aoZerar }: { quiz: QuizAdminCompleto; aoZerar: () => void }) {
  const { dados, erro, buscar } = useBusca<Resultados>(`/admin/quizzes/${quiz.id}/resultados`, 4000)
  const [confirmar, setConfirmar] = useState(false)
  const [falha, setFalha] = useState('')
  if (!dados) return <Carregando erro={erro} aoTentar={() => buscar()} />
  if (!dados.ranking.length)
    return <p className="rounded-[2rem] bg-white p-8 text-lg font-semibold">Ninguém jogou ainda. Assim que alguém escanear um QR, o ranking aparece aqui sozinho.</p>

  const zerar = async () => {
    try {
      await api('DELETE', `/admin/quizzes/${quiz.id}/resultados`)
      setConfirmar(false)
      await buscar()
      aoZerar()
    } catch (e) {
      setFalha((e as Error).message)
    }
  }

  return (
    <div className="grid items-start gap-8 lg:grid-cols-2">
      <section>
        <h2 className="mb-1 font-titulo text-xl">Ranking</h2>
        <p className="mb-4 text-tinta-suave">Atualiza sozinho. Empate em pontos: vence quem respondeu mais perguntas e depois quem foi mais rápido.</p>
        <Ranking linhas={dados.ranking} />
        <div className="mt-6">
          {falha && <Aviso>{falha}</Aviso>}
          {confirmar ? (
            <div className="rounded-2xl border-3 border-erro bg-white p-4">
              <p className="mb-3 font-semibold">Isso apaga o ranking e as respostas de {dados.ranking.length} jogadores. As perguntas e os QR codes continuam.</p>
              <div className="flex gap-3">
                <Botao cor="rosa" tamanho="p" onClick={zerar}>Zerar resultados</Botao>
                <Botao cor="branco" tamanho="p" onClick={() => setConfirmar(false)}>Manter</Botao>
              </div>
            </div>
          ) : <button type="button" onClick={() => setConfirmar(true)} className="font-bold text-erro underline underline-offset-4">Zerar resultados</button>}
        </div>
      </section>

      <section>
        <h2 className="mb-1 font-titulo text-xl">Como responderam</h2>
        <p className="mb-4 text-tinta-suave">A barra verde é a resposta certa.</p>
        <ol className="grid gap-4">
          {dados.perguntas.map((p, n) => {
            const total = p.escolhas.reduce((a, b) => a + b, 0) + p.semTempo
            const taxa = total ? Math.round((p.escolhas[p.correta] / total) * 100) : 0
            return (
              <li key={p.id} className="rounded-3xl bg-white p-4">
                <div className="flex items-start gap-3">
                  <span className="font-titulo">{n + 1}</span>
                  <h3 className="flex-1 leading-snug font-bold">{p.enunciado}</h3>
                  <span className="shrink-0 text-sm font-semibold text-tinta-suave">{total ? `${taxa}% acertaram` : 'Sem respostas'}</span>
                </div>
                {total > 0 && (
                  <ul className="mt-3 grid gap-1.5">
                    {p.opcoes.map((opcao, i) => (
                      <li key={i} className="flex items-center gap-2.5 text-sm">
                        <span className="w-4 font-bold">{LETRAS[i]}</span>
                        <span className="w-28 truncate" title={opcao}>{opcao}</span>
                        <span className="h-4 flex-1 overflow-hidden rounded-md bg-papel">
                          <span className={`block h-full rounded-md ${i === p.correta ? 'bg-verde' : 'bg-tinta-suave/45'}`} style={{ width: `${(p.escolhas[i] / total) * 100}%` }} />
                        </span>
                        <span className="w-5 text-right font-bold tabular-nums">{p.escolhas[i]}</span>
                      </li>
                    ))}
                    {p.semTempo > 0 && <li className="text-sm text-tinta-suave">{p.semTempo} sem resposta a tempo</li>}
                  </ul>
                )}
              </li>
            )
          })}
        </ol>
      </section>
    </div>
  )
}
