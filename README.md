# Half Past Shade

Jogo de quebra-cabeça para navegador em que uma criatura só sobrevive na sombra. O jogador controla a hora para deslocar o sol e montar caminhos até a saída. O nome de trabalho no [PRD](PRD.md) é **Sombra**.

O projeto usa **JavaScript, Three.js, Vite e Vitest**. Os requisitos, o planejamento e as decisões de design estão em [PRD.md](PRD.md). As instruções de desenvolvimento estão em [AGENTS.md](AGENTS.md) e [CLAUDE.md](CLAUDE.md), mantidos com conteúdo idêntico.

## Estado atual

Template inicial com uma cena do Three.js: um cubo verde girando, câmera em perspectiva, canvas ocupando a janela e ajuste automático ao redimensionar. A animação usa tempo decorrido e os recursos são liberados durante a recarga de módulos do Vite.

As mecânicas de relógio, sol, sombras analíticas, movimento, morte e fases **ainda não estão implementadas**. A cena demonstrativa não representa a direção visual definida para o jogo nem define a câmera final.

A direção visual é um mundo próprio, alegre e acolhedor, com modelos extremamente simples e low-poly, cores predominantemente quentes e efeitos leves de PS1 e TV de tubo. O foco é a sensação de um jogo antigo de quebra-cabeça, com leitura clara de luz e sombra. A implementação visual virá após o greybox jogável; paleta exata, ajustes dos filtros e câmera continuam pendentes de validação, conforme a seção 9 do PRD.

## Pré-requisitos

- **Node.js 24 LTS**, com npm. O arquivo `.nvmrc` indica a versão principal.
- Navegador com suporte a WebGL 2.

No PowerShell, se a execução de `npm.ps1` estiver bloqueada, substitua `npm` por `npm.cmd` nos comandos. Não é necessário alterar a política de execução.

## Instalar e executar

Abra um terminal na pasta **`half-past-shade`**:

```sh
npm ci
npm run dev
```

Abra o endereço exibido no terminal, normalmente `http://localhost:5173`. O Vite atualiza a página durante o desenvolvimento. Use `Ctrl+C` para encerrar o servidor.

As dependências têm versões exatas e o `package-lock.json` registra a instalação reproduzível. Ao alterar uma dependência intencionalmente, use `npm install` para atualizar o lockfile junto com o `package.json`.

## Executar os testes

```sh
npm test
```

Para acompanhar as alterações:

```sh
npm run test:watch
```

**Ainda não há testes unitários**, pois o template contém apenas apresentação visual. Nesta etapa os scripts usam `--passWithNoTests`: o Vitest informa que não encontrou testes e encerra sem erro. Isso confirma apenas que o executor está configurado, não que alguma mecânica foi validada.

Ao implementar as mecânicas, crie testes `*.test.js` em `tests/` ou junto dos módulos de lógica e remova `--passWithNoTests` dos scripts. O ambiente padrão é Node.js, sem navegador ou WebGL. Para exigir uma suíte não vazia desde já, use:

```sh
npm exec -- vitest run
```

Testes são obrigatórios para regras essenciais que não podem regredir: geometria e consultas de sombra, limites do relógio, determinismo, colisões, morte e conclusão das fases, conforme cada mecânica entrar. Avalie a necessidade e a cobertura existente antes de adicionar testes. Nunca teste aparência, renderização, layout ou animações.

Todo código e todos os testes devem estar em inglês. A documentação deve estar em pt-BR com acentuação correta.

## Build de produção

```sh
npm run build
npm run preview
```

O build gera `dist/`. O preview serve essa saída localmente, normalmente em `http://localhost:4173`, e deve ser iniciado depois do build. Ele serve para conferência local, não para hospedagem em produção.

O Vite usa caminhos relativos (`base: './'`) para permitir a distribuição HTML5 no itch.io. Para preparar o envio, compacte **o conteúdo de `dist/`**, deixando `index.html` na raiz do ZIP. A publicação não é automática.

Abra o projeto pelo servidor de desenvolvimento ou pelo preview; abrir `index.html` diretamente no explorador de arquivos não substitui esses comandos.

## Estrutura

```text
half-past-shade/
  AGENTS.md          # Contexto e regras de desenvolvimento
  CLAUDE.md          # Mesmo conteúdo de AGENTS.md
  PRD.md             # Requisitos e registro de decisões
  README.md          # Instalação e uso
  package.json       # Comandos e dependências exatas
  package-lock.json  # Instalação reproduzível
  vite.config.js     # Caminhos relativos para o build HTML5
  index.html         # Página de entrada
  src/
    main.js          # Cena, câmera, renderizador e ciclo de animação
    style.css        # Estilo do canvas
```

Os módulos de simulação e a geometria analítica devem ser independentes do Three.js e do DOM. Conforme o jogo evoluir, siga a divisão de módulos sugerida na seção 6 do PRD, mantendo fases em JSON e parâmetros ajustáveis separados da apresentação.

## Validação antes de concluir alterações de código

```sh
npm test
npm run build
```

Commits devem usar pt-BR com acentuação e prefixos convencionais, por exemplo: `chore: configura a base do projeto`. Somente o usuário realiza os commits.

Referências: [instalação do Three.js](https://threejs.org/manual/pages/installation.html), [guia do Vite](https://vite.dev/guide/) e [guia do Vitest](https://vitest.dev/guide/).
