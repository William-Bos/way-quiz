import { randomBytes } from 'node:crypto'
import type { Cor, DadosPergunta, DadosQuiz } from '../comum/tipos.ts'
import { novoCodigo, type Consultas } from './banco.ts'

const p = (enunciado: string, opcoes: string[], correta: number, pontos: number, tempo: number, dica: string,
  explicacao: string): DadosPergunta => ({ enunciado, opcoes, correta, pontos, tempo, dica, explicacao })

const QUIZZES: (DadosQuiz & { perguntas: DadosPergunta[] })[] = [
  {
    titulo: 'Desafio da Padaria Girassol',
    descricao: 'Sente, peça um café e responda tudo de uma vez.',
    cor: 'laranja', modo: 'sequencia', situacao: 'aberto',
    perguntas: [
      p('Qual ingrediente faz o pão crescer?', ['Sal', 'Fermento', 'Manteiga', 'Leite'], 1, 100, 20, '',
        'O fermento come os açúcares da massa e solta gás, que forma as bolhas.'),
      p('O pão de queijo leva farinha de trigo?', ['Leva', 'Não leva'], 1, 100, 15, '',
        'A receita tradicional usa polvilho, que vem da mandioca.'),
      p('De qual planta vem o chocolate?', ['Cafeeiro', 'Cacaueiro', 'Coqueiro'], 1, 150, 20, '',
        'O chocolate é feito das sementes do cacau, torradas e moídas.'),
    ],
  },
  {
    titulo: 'Caça ao QR da Feira de Ciências',
    descricao: 'Tem um QR code escondido em cada estande. Ache todos e some pontos.',
    cor: 'azul', modo: 'caca', situacao: 'aberto',
    perguntas: [
      p('Qual é o maior planeta do Sistema Solar?', ['Saturno', 'Terra', 'Júpiter', 'Netuno'], 2, 100, 30,
        'Perto do telescópio, na entrada.', 'Dentro de Júpiter caberiam mais de mil planetas Terra.'),
      p('Quantos ossos tem o corpo de um adulto?', ['106', '206', '306'], 1, 150, 30,
        'Ao lado do esqueleto do laboratório.', 'Bebês nascem com mais ossos; vários se juntam durante o crescimento.'),
      p('Qual gás as plantas absorvem para fazer fotossíntese?', ['Oxigênio', 'Gás carbônico', 'Hélio', 'Nitrogênio'], 1, 100, 30,
        'Escondido entre os vasos da horta.', 'Com luz, água e gás carbônico, a planta produz o próprio alimento.'),
      p('O som viaja mais rápido em qual destes?', ['No ar', 'Na água', 'No aço'], 2, 200, 30,
        'Onde a banda da escola ensaia.', 'As partículas do aço são bem mais unidas e passam a vibração adiante depressa.'),
      p('Uma baleia é um peixe?', ['Sim', 'Não'], 1, 50, 15,
        'Embaixo do aquário do corredor.', 'Baleias são mamíferos: respiram ar e amamentam os filhotes.'),
      p('A água pura ferve a quantos graus ao nível do mar?', ['80 °C', '90 °C', '100 °C', '120 °C'], 2, 100, 30,
        'Pergunte para quem cuida do vulcão.', 'Na montanha a pressão é menor, e a água ferve antes dos 100 °C.'),
    ],
  },
]

const JOGADORES: [string, Cor, number][] = [
  ['Bia', 'rosa', 0.95], ['Tonho', 'verde', 0.8], ['Lu', 'amarelo', 0.75], ['Rafa', 'roxo', 0.6],
  ['Dona Cida', 'laranja', 0.7], ['Gui', 'azul', 0.45], ['Nanda', 'verde', 0.55],
]

/** Quizzes fictícios com alguns jogadores, para o painel não abrir vazio. */
export async function criarExemplos(banco: Consultas, agora = Date.now()) {
  // Sorteio com semente fixa: os exemplos saem iguais em toda instalação.
  let semente = 7
  const sorteio = () => (semente = (semente * 16807) % 2147483647) / 2147483647
  const criar = async (sql: string, ...valores: (string | number)[]) =>
    (await banco.um<{ id: number }>(`${sql} RETURNING id`, ...valores))!.id

  const jogadores: { id: number; chance: number }[] = []
  for (const [apelido, cor, chance] of JOGADORES)
    jogadores.push({
      chance,
      id: await criar('INSERT INTO way_quiz.jogador (chave_hash, apelido, cor) VALUES (?, ?, ?)',
        randomBytes(16).toString('hex'), apelido, cor),
    })

  for (const q of QUIZZES) {
    const quizId = await criar(
      'INSERT INTO way_quiz.quiz (codigo, titulo, descricao, cor, modo, situacao) VALUES (?, ?, ?, ?, ?, ?)',
      await novoCodigo(banco), q.titulo, q.descricao, q.cor, q.modo, q.situacao)
    const perguntas: (DadosPergunta & { id: number })[] = []
    for (const [i, d] of q.perguntas.entries())
      perguntas.push({
        ...d,
        id: await criar(
          `INSERT INTO way_quiz.pergunta (quiz_id, codigo, ordem, enunciado, opcoes, correta, pontos, tempo, explicacao, dica)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          quizId, await novoCodigo(banco), i + 1, d.enunciado, JSON.stringify(d.opcoes), d.correta, d.pontos, d.tempo,
          d.explicacao, d.dica),
      })
    for (const jogador of q.modo === 'caca' ? jogadores : jogadores.slice(0, 4)) {
      await banco.rodar('INSERT INTO way_quiz.participacao VALUES (?, ?, ?)', quizId, jogador.id, agora - 3600_000)
      for (const pergunta of perguntas) {
        if (sorteio() > jogador.chance + 0.25) continue
        const acertou = sorteio() < jogador.chance
        const escolha = acertou ? pergunta.correta
          : (pergunta.correta + 1 + Math.floor(sorteio() * (pergunta.opcoes.length - 1))) % pergunta.opcoes.length
        const abriu = agora - 3000_000 + Math.floor(sorteio() * 2000_000)
        await banco.rodar('INSERT INTO way_quiz.resposta VALUES (?, ?, ?, ?, ?, ?, ?)', pergunta.id, jogador.id, abriu,
          abriu + 3000 + Math.floor(sorteio() * 9000), escolha, acertou ? 1 : 0, acertou ? pergunta.pontos : 0)
      }
    }
  }
}
