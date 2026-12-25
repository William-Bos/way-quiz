# Way Quiz: parte técnica

## Rodar
Precisa do Node 22.18 ou mais novo (o servidor é TypeScript executado direto). O banco é um Postgres embutido (PGlite), não precisa instalar nada.

```
npm install
npm run build
npm start
```

- Neste computador: http://localhost:3000
- No celular, no mesmo Wi-Fi: o endereço `https://...:3443` que aparece no terminal
- Organizador: `/#/admin`, senha `way123`

Na primeira vez o celular avisa que o certificado não é conhecido: toque em avançado e continue. O aviso existe porque o navegador só libera a câmera em HTTPS, e na rede local o certificado é gerado pelo próprio servidor. Se o celular não abrir, libere o Node no firewall do Windows. Com esse certificado o jogo e a câmera funcionam, mas instalar na tela inicial como app exige HTTPS de verdade (hospedado) ou `localhost`.

Desenvolvimento: `npm run servidor` e `npm run dev` em dois terminais. Testes: `npm test` (com `TESTE_DATABASE_URL`, roda num Postgres de verdade).

## Variáveis de ambiente (todas opcionais no uso local)
| Nome | Padrão | Para que serve |
|---|---|---|
| `DATABASE_URL` | banco embutido | conexão do Postgres (Supabase); obrigatória na Vercel |
| `SENHA_ADMIN` | `way123` | senha do organizador; obrigatória na Vercel ou quando há `ENDERECO_PUBLICO` |
| `ENDERECO_PUBLICO` | IP da rede local; na Vercel, o domínio do projeto | endereço que vai nos QR codes; definido no uso local, desliga o HTTPS próprio |
| `PORT` / `PORTA_HTTPS` | `3000` / `3443` | portas |
| `PASTA_DADOS` | `dados` | onde ficam o banco e o certificado |
| `SEM_EXEMPLOS` | | `1` começa sem os quizzes de exemplo |

Para recomeçar do zero, pare o servidor e apague a pasta `dados`.

## Vercel + Supabase
1. No Supabase, abra o projeto, clique em **Connect** e copie a conexão **Transaction pooler** (porta 6543), trocando `[YOUR-PASSWORD]` pela senha do banco. A conexão direta não serve: ela usa IPv6 e a Vercel não alcança. Senha com símbolos (`@`, `#`, `/`) precisa ir codificada na URL.
2. Na Vercel, em **Settings > Environment Variables**, crie `DATABASE_URL` (a conexão) e `SENHA_ADMIN` (a senha do organizador).
3. Publique de novo (**Deployments > Redeploy**): variável nova só vale para publicação nova.

Na primeira visita o app cria o schema `way_quiz` com as tabelas e os exemplos. Ele não mexe em outros schemas do mesmo projeto, e o `way_quiz` fica fora da API pública do Supabase. A conexão é criptografada, mas não confere o emissor do certificado do Supabase.

`vercel.json` manda rodar `scripts/vercel.ts`, que monta `.vercel/output` com o site e uma função só com a API (`server/vercel.ts`). O Supabase grátis pausa depois de uma semana sem uso; é só reativar no painel.

## Organização
- `comum/tipos.ts`: formatos trocados entre servidor e telas
- `server/app.ts`: rotas; `banco.ts`: conexão e tabelas; `index.ts`: entrada local; `vercel.ts`: entrada da Vercel; `validacao.ts`: entrada; `exemplos.ts`: dados fictícios
- `src/telas/jogador` e `src/telas/admin`; leitor de QR em `src/componentes/Leitor.tsx`

## Regras
- O QR guarda `endereço/#/c/CÓDIGO`. O leitor do app usa só o código, então o QR impresso continua valendo se o endereço mudar.
- A resposta certa só sai do servidor depois que a pessoa responde.
- O tempo conta no servidor desde a primeira abertura; fechar e voltar não reinicia.
- Cada pergunta aceita uma resposta por aparelho. Quem limpa os dados do navegador vira outro jogador.
- Desempate: pontos, quantidade respondida, menor tempo somado.
- Mudar o gabarito ou os pontos corrige a nota de quem já respondeu.
