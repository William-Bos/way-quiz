# Way Quiz: parte técnica

## Rodar
Precisa do Node 22.18 ou mais novo (o servidor é TypeScript executado direto e usa o SQLite embutido).

```
npm install
npm run build
npm start
```

- Neste computador: http://localhost:3000
- No celular, no mesmo Wi-Fi: o endereço `https://...:3443` que aparece no terminal
- Organizador: `/#/admin`, senha `way123`

Na primeira vez o celular avisa que o certificado não é conhecido: toque em avançado e continue. O aviso existe porque o navegador só libera a câmera em HTTPS, e na rede local o certificado é gerado pelo próprio servidor. Se o celular não abrir, libere o Node no firewall do Windows. Com esse certificado o jogo e a câmera funcionam, mas instalar na tela inicial como app exige HTTPS de verdade (hospedado) ou `localhost`.

Desenvolvimento: `npm run servidor` e `npm run dev` em dois terminais. Testes: `npm test`.

## Variáveis de ambiente (todas opcionais no uso local)
| Nome | Padrão | Para que serve |
|---|---|---|
| `SENHA_ADMIN` | `way123` | senha do organizador; obrigatória quando há `ENDERECO_PUBLICO` |
| `ENDERECO_PUBLICO` | IP da rede local | endereço que vai nos QR codes; definido, desliga o HTTPS próprio |
| `PORT` / `PORTA_HTTPS` | `3000` / `3443` | portas |
| `PASTA_DADOS` | `dados` | onde ficam o banco e o certificado |
| `SEM_EXEMPLOS` | | `1` começa sem os quizzes de exemplo |

Para recomeçar do zero, pare o servidor e apague a pasta `dados`.

## Hospedar
É um processo Node só, que serve a API e o site. Precisa de disco permanente para `PASTA_DADOS`; em plano grátis sem disco, os quizzes somem a cada reinício.

## Organização
- `comum/tipos.ts`: formatos trocados entre servidor e telas
- `server/app.ts`: rotas; `banco.ts`: tabelas; `validacao.ts`: entrada; `exemplos.ts`: dados fictícios
- `src/telas/jogador` e `src/telas/admin`; leitor de QR em `src/componentes/Leitor.tsx`

## Regras
- O QR guarda `endereço/#/c/CÓDIGO`. O leitor do app usa só o código, então o QR impresso continua valendo se o endereço mudar.
- A resposta certa só sai do servidor depois que a pessoa responde.
- O tempo conta no servidor desde a primeira abertura; fechar e voltar não reinicia.
- Cada pergunta aceita uma resposta por aparelho. Quem limpa os dados do navegador vira outro jogador.
- Desempate: pontos, quantidade respondida, menor tempo somado.
- Mudar o gabarito ou os pontos corrige a nota de quem já respondeu.
