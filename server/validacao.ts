import { CORES, type Cor, type DadosPergunta, type DadosQuiz, type Jogador } from '../comum/tipos.ts'

/** Erro com mensagem que pode aparecer na tela. */
export class Falha extends Error {
  status: number
  constructor(status: number, mensagem: string) {
    super(mensagem)
    this.status = status
  }
}

type Corpo = Record<string, unknown>

function objeto(valor: unknown): Corpo {
  return valor && typeof valor === 'object' ? (valor as Corpo) : {}
}

function texto(valor: unknown, nome: string, max: number, obrigatorio = true): string {
  const limpo = typeof valor === 'string' ? valor.trim() : ''
  if (obrigatorio && !limpo) throw new Falha(400, `Preencha ${nome}.`)
  if (limpo.length > max) throw new Falha(400, `Encurte ${nome}: o limite é ${max} caracteres.`)
  return limpo
}

function inteiro(valor: unknown, nome: string, min: number, max: number): number {
  if (typeof valor !== 'number' || !Number.isInteger(valor) || valor < min || valor > max)
    throw new Falha(400, `${nome} deve ficar entre ${min} e ${max}.`)
  return valor
}

function umDe<T extends string>(valor: unknown, lista: readonly T[], nome: string): T {
  if (!lista.includes(valor as T)) throw new Falha(400, `Escolha ${nome}.`)
  return valor as T
}

export function lerQuiz(corpo: unknown): DadosQuiz {
  const c = objeto(corpo)
  return {
    titulo: texto(c.titulo, 'o nome do quiz', 60),
    descricao: texto(c.descricao, 'a descrição', 200, false),
    cor: umDe<Cor>(c.cor, CORES, 'uma cor'),
    modo: umDe(c.modo, ['caca', 'sequencia'] as const, 'como o quiz funciona'),
    situacao: umDe(c.situacao, ['rascunho', 'aberto', 'encerrado'] as const, 'a situação do quiz'),
  }
}

export function lerPergunta(corpo: unknown): DadosPergunta {
  const c = objeto(corpo)
  const opcoes = Array.isArray(c.opcoes) ? c.opcoes : []
  if (opcoes.length < 2 || opcoes.length > 4) throw new Falha(400, 'A pergunta precisa de 2 a 4 opções.')
  const lidas = opcoes.map((o, i) => texto(o, `a opção ${'ABCD'[i]}`, 100))
  if (new Set(lidas.map((o) => o.toLowerCase())).size < lidas.length)
    throw new Falha(400, 'Há duas opções iguais.')
  return {
    enunciado: texto(c.enunciado, 'a pergunta', 220),
    opcoes: lidas,
    correta: inteiro(c.correta, 'A opção certa', 0, lidas.length - 1),
    pontos: inteiro(c.pontos, 'Os pontos', 1, 1000),
    tempo: inteiro(c.tempo, 'O tempo', 0, 600),
    explicacao: texto(c.explicacao, 'a explicação', 300, false),
    dica: texto(c.dica, 'a pista', 120, false),
  }
}

export function lerJogador(corpo: unknown): Jogador {
  const c = objeto(corpo)
  return { apelido: texto(c.apelido, 'seu apelido', 20), cor: umDe<Cor>(c.cor, CORES, 'uma cor') }
}
