# Way Quiz
- PWA de quiz com QR codes. Vite + React 19 + TS + Tailwind 4; servidor Express em TypeScript executado direto pelo Node, com Postgres (Supabase na Vercel, PGlite local). Tabelas sempre com o prefixo `way_quiz.`; entrada local em `server/index.ts` e da Vercel em `server/vercel.ts`. Tipos em `comum/tipos.ts`.
- Português nos textos e no código. Dados fictícios.
- A resposta certa e o tempo são controlados pelo servidor (`server/app.ts`); nunca mandar o gabarito antes da resposta.
- Cores: classes `cor-*` em `src/estilo.css` (cada uma já traz o contraste do texto). Mascote: `Way` em `src/componentes/ui.tsx`.
- Registrar mudanças em `docs/planejamento.md`. Testar: `npm test && npm run build`.
- README.md é vitrine para contratante: o que resolve, link da demo, prints, funcionalidades, tecnologias em uma linha e aviso de demonstração com empresa fictícia. Nada de variáveis de ambiente, comandos, caminhos de arquivo ou deploy no README: isso vai em `docs/TECNICO.md`.
