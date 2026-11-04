# Half Past Shade

Leia `PRD.md` e `README.md` antes de começar qualquer tarefa. O PRD é a fonte dos requisitos, das decisões e do escopo. Ele usa **Sombra** como nome de trabalho do jogo. Responda sempre em português do Brasil.

`AGENTS.md` e `CLAUDE.md` devem ter conteúdo idêntico. Atualize os dois na mesma alteração quando mudar estas instruções.

## Contexto do jogo

- Jogo de quebra-cabeça para navegador, criado para a Game Off 2026, tema SHIFT. A criatura sobrevive apenas na sombra; o jogador muda a hora para deslocar o sol e abrir caminhos.
- Fora do modo tempo, WASD/setas movem a criatura. Segurar Shift imobiliza a criatura e A/D ou esquerda/direita alteram a hora. O tempo só muda por ação do jogador.
- O mundo é determinístico: sol, nuvens e carros dependem da hora. A mesma hora deve produzir o mesmo estado do mundo.
- A geometria analítica é a fonte da verdade para as sombras e a segurança da criatura. Nunca baseie a jogabilidade no shadow map da GPU.
- A morte depende do centro da criatura; amostras na borda servem para avisar perigo. A criatura pode entrar na luz e morrer, sem bloqueio automático na fronteira.
- A direção visual definida é um mundo próprio, alegre, envolvente e acolhedor, com modelos extremamente simples e low-poly, cores predominantemente quentes e efeitos leves de PS1 e TV de tubo. Formas e proporções devem servir aos puzzles; realismo não é objetivo. Preserve a legibilidade de luz e sombra.
- A paleta exata, os ajustes dos filtros, a câmera definitiva e o comportamento de Shift à noite continuam pendentes no PRD. Não transforme sugestões em decisões sem consultar o usuário.
- Fases noturnas são meta extra. Respeite as regras de corte do PRD; não antecipe arte final antes do greybox jogável nem amplie o escopo sem necessidade.

## Stack e estrutura

- **JavaScript com módulos ES, Three.js, Vite e Vitest**, sem engine e sem biblioteca de física. Mantenha as dependências no mínimo necessário. A linguagem escolhida neste setup é JavaScript.
- Use **Node.js 24 LTS**. Mantenha dependências com versões exatas no `package.json` e mantenha o `package-lock.json` atualizado.
- O projeto web fica na raiz. A entrada é `index.html`, o bootstrap é `src/main.js` e a saída de produção é `dist/`.
- Use `npm ci` para instalar, `npm run dev` para desenvolver, `npm run build` para compilar, `npm run preview` para conferir o build, `npm test` para executar a suíte e `npm run test:watch` durante o desenvolvimento.
- No PowerShell, use `npm.cmd` caso a política de scripts bloqueie `npm.ps1`; não altere a política do sistema.
- Preserve caminhos relativos no build para permitir a distribuição HTML5 no itch.io. Nunca versione `node_modules/`, `dist/` ou segredos.

## Testes obrigatórios para mecânicas essenciais

- **Testes unitários são obrigatórios ao implementar ou alterar mecânicas essenciais que não podem regredir.** Correções de bugs nessas mecânicas devem incluir um teste que reproduza o problema e proteja o comportamento esperado.
- **Analise se cabe um teste antes de escrevê-lo:** identifique a regra essencial, o cenário de falha, a regressão evitada e a cobertura existente. Acrescente apenas a proteção que faltar. Testes que só repetem a implementação ou não protegem uma regra essencial não cabem.
- Priorize geometria das sombras, convex hull, projeções direcionais e pontuais, point-in-polygon, limites de elevação, oclusores flutuantes, casos `z >= H` em luz pontual, limites do relógio, determinismo, colisões, morte, reinício, vitória e progresso quando essas mecânicas forem implementadas.
- Teste a lógica pura, sem exigir WebGL, DOM ou renderizador. `shadow/geometry.js` deve ser independente do Three.js, conforme o PRD.
- **Nunca crie testes sobre visual:** aparência, cores, fontes, layout, animações, efeitos, renderização, arte ou comparação de capturas. A avaliação visual é feita jogando. Teste uma regra de estado na camada de lógica, separada da apresentação.
- Alterações exclusivamente visuais ou documentais não exigem novos testes. Explique brevemente quando um teste não couber. Não crie testes decorativos ou redundantes apenas para aumentar cobertura.
- O template inicial contém somente apresentação, portanto a suíte pode estar vazia nesta etapa. Informe isso explicitamente. Ao entrar o primeiro teste de mecânica, remova `--passWithNoTests` dos scripts.
- Antes de concluir alterações de código, execute `npm test` e `npm run build`. Informe falhas e impedimentos com honestidade; nunca declare testes aprovados sem executá-los nem confunda suíte vazia com mecânicas validadas.

## Idioma do código e da documentação

- **Todo código deve ser escrito em inglês**, incluindo nomes de arquivos de código, classes, funções, variáveis, constantes, módulos e comentários.
- **Os testes também devem estar integralmente em inglês**, incluindo nomes dos arquivos, descrições de casos, identificadores e comentários.
- **Toda documentação deve estar em pt-BR, com acentuação correta**, incluindo README, PRD, instruções de contexto, registros de decisões e descrições de alterações.
- Textos exibidos ao jogador são conteúdo e não devem ser confundidos com identificadores de código. Separe-os da lógica para permitir localização.

## Commits e histórico

- **Não execute `git commit`, `git push` ou comandos que reescrevam o histórico.** O usuário cuida dos commits e da publicação.
- **Mensagens de commit em pt-BR, com acentuação correta**, usando o prefixo convencional apropriado: `feat`, `fix`, `style`, `refactor`, `test`, `docs`, `chore`, `perf`, `build` ou `ci`.
- Formato: `prefixo: descrição curta no imperativo`. Exemplo: `feat: adiciona projeção analítica das sombras`.
- Ao fechar um escopo coerente, sugira uma mensagem que cubra o escopo completo; evite sugerir um commit para cada ajuste pequeno.

## Arquitetura e acompanhamento

- Separe simulação, dados e apresentação. Mecânicas essenciais devem ser módulos puros e testáveis; o Three.js apresenta o estado calculado pela lógica.
- Centralize constantes ajustáveis em `src/config.js` quando forem necessárias. Fases vivem em JSON em `levels/`, com atualização por HMR conforme forem implementadas.
- Mantenha materiais, luz e filtros configuráveis para validar variações dentro da direção visual definida no PRD. Implemente arte final e filtros após o greybox jogável. Não use arte gerada por IA no visual principal.
- No greybox jogável, disponibilize o overlay F1 desde o início, apenas em desenvolvimento, com polígonos, amostras da criatura e hora atual.
- Proteja leitura e escrita de progresso em `localStorage` com `try/catch`, quando implementadas.
- Ao terminar cada marco, atualize o registro de decisões na seção 15 do `PRD.md`. Não marque uma mecânica como implementada só porque sua estrutura foi criada.
