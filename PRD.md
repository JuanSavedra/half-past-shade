# PRD — Sombra (Game Off 2026)

> Documento de requisitos do produto para guiar o desenvolvimento no Claude Code.
> Status: rascunho v2 — 03/11/2026. **Direção visual definida; ajustes e validação após o greybox jogável** (ver seção 9).

---

## 1. Contexto da jam

| Item | Valor |
|---|---|
| Jam | GitHub Game Off 2026 — https://itch.io/jam/game-off-2026 |
| Tema | **SHIFT** |
| Prazo de envio | **1º de dezembro de 2026, 13:37 PST = 18:37 (horário de Brasília)** |
| Meta interna de envio | 29/11 (deixar 2 dias de folga) |
| Votação | Pelos participantes, até 1º de janeiro de 2027 |
| Categorias avaliadas | Overall, Gameplay, Graphics, Audio, Innovation, Theme Interpretation |

### Regras obrigatórias
- O código-fonte precisa ficar num **repositório público no GitHub**, com push antes do prazo.
- O jogo precisa ser **enviado na página da jam no itch.io**.
- **Uso de IA:** este ano o formulário de envio terá um campo para declarar uso de IA. O organizador disse que talvez inclua níveis, separando "nenhuma", "um pouco de assistência" e "feito majoritariamente por IA". Na comunidade há gente pedindo filtro para separar jogos feitos com IA. **Código escrito com Claude Code conta como assistência de IA e deve ser declarado.** Evitar arte gerada por IA, porque pode custar votos em Graphics (ver seção 9.4).

### Interpretação do tema
O tema funciona em três camadas, e isso é o ponto forte em Innovation e Theme Interpretation:
1. **Tecla Shift:** é ela que controla o tempo.
2. **Mudar a hora (time shift):** o jogador desloca o sol pelo céu.
3. **Sombras que se deslocam (shifting shadows):** caminhos abrem e fecham.

A página da jam sugere como inspiração um horror de turno noturno e jogos de transitar entre mundos. Muitas entradas vão por aí, e o Sombra fica deliberadamente fora dessa linha.

---

## 2. Visão do produto

**Pitch:** você é uma criaturinha feita de sombra que só sobrevive no escuro. Você não consegue mover a sombra até onde quer, mas consegue mover o sol.

**Fantasia do jogador:** "Eu controlo o dia." Cada fase é um quebra-cabeça de espaço e tempo, em que o jogador estica, encolhe e gira sombras para montar um caminho até a saída.

**Tom e identidade do mundo:** alegre, envolvente e acolhedor, com a sensação de um jogo antigo de quebra-cabeça. O cenário é um mundo próprio, com formas e regras coerentes com a experiência desejada. Proporções, arquitetura e cores podem ser inventadas; o realismo não é um objetivo.

**Pilares de design**
1. **Uma mecânica, explorada a fundo.** Tudo nasce de "Shift muda a hora → sombras mudam".
2. **Leitura instantânea.** Em menos de 1 segundo o jogador deve saber o que é luz e o que é sombra.
3. **Morte barata, tentativa rápida.** Reiniciar a fase leva menos de 0,5 s.
4. **Determinismo.** O mundo inteiro é função da hora do relógio. Mesma hora, mesmo estado, sem aleatoriedade.

**Referência e diferenciação:** o Schim (2025) já tem uma criatura de sombra que pula entre sombras. O diferencial do Sombra é **controlar o sol e a hora do dia**, e isso precisa ficar evidente desde a primeira fase.

**Público:** quem joga e avalia jams. Joga de 5 a 15 minutos por título, no navegador, sem tutorial longo.

**Meta de duração:** de 15 a 25 minutos para completar as 12 fases principais.

---

## 3. Restrições técnicas (decididas)

| Decisão | Valor |
|---|---|
| Linguagem | JavaScript (TypeScript opcional, decidir no setup) |
| Renderização | **Three.js** (biblioteca, não engine) |
| Build | Vite → site estático |
| Plataforma | **Navegador (HTML5)**, porque jogos de jam que rodam no navegador recebem muito mais avaliações |
| Entrega | zip do build enviado ao itch.io como HTML5; GitHub Pages opcional |
| Engine | Nenhuma. Não usar Babylon, PlayCanvas etc. |
| Dependências extras | O mínimo possível. Física **não** é necessária. |

---

## 4. Mecânica central

### 4.1 Loop de jogo
1. A fase começa com a criatura numa sombra e a saída visível em outro ponto.
2. O jogador observa e planeja.
3. **Fora do modo tempo:** move a criatura com WASD ou setas.
4. **Segurando Shift:** entra no modo tempo. A criatura fica parada e A/D (ou ←/→) movem o relógio para trás e para frente.
5. Se o centro da criatura ficar na luz, ela **derrete** e a fase reinicia.
6. Chegar à porta de saída sem tocar a luz conclui a fase.

### 4.2 Regra-chave de tensão
**A sombra onde a criatura está também se move quando o tempo muda.** Avançar o tempo para abrir um caminho pode deixar a criatura exposta onde ela está parada. Boa parte do design de fases gira em torno disso: o jogador precisa avançar o tempo em etapas, andar, avançar de novo, voltar.

### 4.3 O tempo
- O tempo **só passa quando o jogador mexe nele**. Fora do modo tempo, o mundo fica congelado, salvo animações decorativas como folhas e pássaros.
- Cada fase define `timeMin`, `timeMax` e `timeStart`. Limitar a janela de horário é uma ferramenta de puzzle.
- A velocidade de varredura é configurável. Sugestão: 1 hora de jogo por segundo, com aceleração se o botão ficar segurado.
- **Opcional:** Shift + roda do mouse como controle fino.

### 4.4 Modelo do sol
- O dia vai das 06:00 às 18:00, com `t = (hora − 6) / 12` variando de 0 a 1.
- **Azimute:** do leste ao oeste, com rotação por fase (`sunAzimuthOffset`).
- **Elevação:** `elev = maxElev · sin(π · t)`, limitada a no mínimo `minElev` (sugestão: 8°). Sem esse limite, as sombras ficam infinitas perto do horizonte.
- **Comprimento da sombra** de um objeto de altura h: `h / tan(elev)`.
- **Visual:** a cor e a intensidade da luz e do céu mudam com a hora para dar o feedback de "mudei a hora", dentro da direção quente e acolhedora da seção 9. As transições podem ser estilizadas; não precisam reproduzir as cores de um dia real.

### 4.5 Morte
- A morte é decidida pelo **centro** da criatura.
- 4 pontos de amostragem na borda (a cerca de 0,6 do raio) controlam um **aviso** visual e sonoro, como fumaça e chiado, quando a borda toca a luz.
- Tolerância opcional de cerca de 0,1 s antes de matar, para compensar imprecisão de borda. É um valor ajustável.
- O derretimento usa animação curta com partículas (0,3 a 0,5 s) e reinício automático.

### 4.6 Controles
| Ação | Tecla |
|---|---|
| Mover | WASD / setas |
| Modo tempo | Segurar Shift |
| Tempo −/+ (com Shift) | A/D ou ←/→ (opcional: roda do mouse) |
| Reiniciar fase | R |
| Pausa / menu | Esc |
| Debug: ver polígonos de sombra e raios | F1 (apenas em build de desenvolvimento) |

**Acessibilidade:** opção de Shift como alternância (toggle) em vez de segurar; velocidade de varredura ajustável.

---

## 5. Objetos e mecânicas por camada

Todo objeto que projeta sombra é um **oclusor**, definido como um prisma convexo: uma área de base no chão (polígono ou círculo aproximado) entre as alturas `z0` e `z1`.

| Objeto | Modelo de oclusor | Mecânica |
|---|---|---|
| Prédio | Base retangular, z0 = 0, z1 = altura | Sombra grande, bloqueia passagem |
| Árvore | Tronco (prisma fino) + copa (prisma flutuante, z0 > 0) | A sombra da copa "descola" da base |
| Poste | Prisma fino e alto | Sombra estreita e comprida, serve para ligar sombras |
| Toldo / marquise / ponto de ônibus | Prisma flutuante | Área segura que muda pouco ao longo do dia |
| Nuvem | Prisma flutuante muito alto, cuja posição é **função da hora** | Sombra móvel, mas determinística |
| Carro | Prisma baixo que percorre um caminho como **função da hora** | Sombra que anda: dá para "pegar carona" |
| Porta de saída | Área-alvo encostada num prédio | Condição de vitória |

**Por que nuvens e carros dependem da hora:** se eles se movessem em tempo real, os puzzles deixariam de ser determinísticos. Atrelados ao relógio, avançar ou voltar o tempo move tudo de forma consistente, e "voltar o tempo para o carro voltar" vira parte do puzzle.

### 5.1 Fases noturnas (meta extra, só se sobrar tempo)
- Postes de luz são **luzes pontuais** com raio de alcance. A lógica se inverte: a sombra aponta para longe de cada poste.
- **Regra de segurança:** um ponto é seguro se, para **toda** lâmpada que o alcança, ele estiver na sombra de algum oclusor. Fora do raio de todas as lâmpadas, está escuro e seguro.
- **Questão em aberto:** o que o Shift faz à noite? Propostas, em ordem de preferência:
  1. O tempo continua controlável e postes ligam e desligam em horários fixos ("o poste da praça apaga às 02:00").
  2. Faróis de carros funcionam como luzes móveis atreladas ao relógio.
  3. A lua funciona como um segundo sol, mais fraco.

---

## 6. Arquitetura técnica

### 6.1 Fonte da verdade: geometria analítica, não o shadow map
**Decisão:** a jogabilidade **não** depende do shadow map da GPU. Ela usa geometria calculada a partir dos mesmos dados dos oclusores. Os motivos:
- O shadow map tem serrilhado, *acne* e ajuste de *bias*, então a sombra visível e a lógica poderiam discordar ("eu estava na sombra!").
- A geometria analítica é exata, barata e testável com testes unitários.

**Sombra no chão de um oclusor sob luz direcional** (sol na direção horizontal `s`, de comprimento unitário, apontando para o sol, com elevação `elev`):
```
desloc(z) = -s * (z / tan(elev))              // deslocamento no plano do chão
sombra    = convexHull( base + desloc(z0)  ∪  base + desloc(z1) )
```
Com z0 = 0, isso equivale a juntar a base com a cópia deslocada.

**Sombra no chão sob luz pontual** (lâmpada na posição `L`, com altura `H`; vale apenas para z < H):
```
proj(P, z) = L_xy + (P_xy - L_xy) * H / (H - z)
sombra     = convexHull( proj(vértices, z0) ∪ proj(vértices, z1) )
```

**Teste de jogabilidade:** a criatura está na sombra se o ponto estiver dentro de qualquer polígono de sombra (point-in-polygon). Como alternativa equivalente para conferência, dá para lançar um raio do ponto até o sol contra as caixas dos oclusores.

### 6.2 Renderização das sombras
| Opção | Prós | Contras |
|---|---|---|
| **A. Polígonos analíticos desenhados no chão** (recomendada) | Batem 100% com a jogabilidade; fáceis de estilizar (borda nítida, cor sólida, contorno) | Não projetam sombra nas paredes de outros prédios |
| B. Shadow map do Three.js (DirectionalLight) | Visual "realista" de graça | Pode divergir da lógica; câmera de sombra precisa cobrir sombras longas no fim da tarde |
| C. Híbrido | A no chão + B só para dar volume aos objetos (chão com `receiveShadow = false`) | Mais trabalho de ajuste |

**Recomendação:** começar com A. Após o greybox jogável, avaliar C apenas se ajudar o volume e a leitura dentro da direção visual da seção 9.

### 6.3 Câmera
- Câmera **ortográfica**, de cima e inclinada (entre 55° e 70°) ou isométrica. Ver seção 9.
- **Risco:** prédios escondendo o chão e a criatura. Mitigações: prédios baixos, transparência ou corte quando o prédio fica entre a câmera e a criatura, e contorno da criatura visível através de objetos.

### 6.4 Formato de fase (JSON)
```json
{
  "id": "04-ponte",
  "name": "Ponte de sombra",
  "bounds": { "w": 30, "h": 20 },
  "sun": { "maxElev": 65, "minElev": 8, "azimuthOffset": 0 },
  "time": { "min": 12.0, "max": 18.0, "start": 13.0 },
  "start": { "x": 3, "y": 4 },
  "exit":  { "x": 26, "y": 15, "w": 1.5, "h": 1 },
  "occluders": [
    { "type": "building", "x": 12, "y": 2, "w": 6, "d": 5, "h": 14 },
    { "type": "tree", "x": 3, "y": 4, "trunkH": 2, "canopyR": 2, "canopyZ0": 2, "canopyZ1": 5 },
    { "type": "pole", "x": 18, "y": 10, "h": 7 },
    { "type": "cloud", "path": [[0,5],[30,8]], "tStart": 12, "tEnd": 18, "z": 40, "shape": "blob1" },
    { "type": "car", "path": [[0,12],[30,12]], "tStart": 14, "tEnd": 17, "w": 2, "d": 1, "h": 1.4 }
  ]
}
```
Recarregar a fase automaticamente quando o JSON mudar (via HMR do Vite) acelera o design de fases.

### 6.5 Estrutura sugerida do repositório
```
/src
  main.js            // bootstrap, loop
  config.js          // constantes ajustáveis (velocidades, raios, tolerâncias)
  time/clock.js      // hora atual, limites, varredura
  time/sun.js        // hora → azimute, elevação, cor da luz
  world/level.js     // carrega JSON, instancia oclusores
  world/occluders.js // tipos e posição em função da hora
  shadow/geometry.js // convexHull, projeções, pointInPolygon (puro, testável)
  shadow/query.js    // isInShadow(point, time)
  shadow/render.js   // desenha os polígonos no chão
  player/creature.js // movimento, colisão com bases, amostragem, morte
  fx/                // derretimento, fumaça, transições
  audio/             // ambiente por hora do dia, efeitos
  ui/                // relógio, arco do sol, menus, seleção de fase
  debug/overlay.js   // F1: polígonos, raios, pontos de amostragem
/levels/*.json
/tests/shadow.test.js  // Vitest: geometria de sombra
```

### 6.6 Colisão e movimento
- A criatura é um círculo e colide com as bases dos prédios, troncos e postes (colisão 2D círculo contra polígono, no plano do chão).
- Ela pode andar para a luz, mas isso a mata. Não há bloqueio automático na borda.
- Velocidade constante, sem inércia ou com inércia mínima, para dar precisão.

### 6.7 Desempenho
Algumas dezenas de oclusores, recalculados só quando a hora muda. O custo de processamento é desprezível. O orçamento real está na renderização: manter o número de draw calls baixo.

---

## 7. Plano de fases (12 principais)

| # | Nome provisório | Ensina / introduz |
|---|---|---|
| 1 | Primeiros passos | Andar; luz mata. Tempo bloqueado. |
| 2 | A hora certa | Shift + A/D: avançar o tempo para a sombra alcançar a saída |
| 3 | Sua sombra também anda | A sombra de partida some se o jogador avançar demais: tempo em etapas |
| 4 | Ponte de sombra | O exemplo original: no fim da tarde, a sombra do prédio atravessa a praça |
| 5 | O poste | Voltar o tempo para a sombra do poste encostar na do prédio |
| 6 | Ida e volta | Metade do caminho só fica na sombra de manhã, a outra só à tarde |
| 7 | Marquise | Oclusores flutuantes como áreas seguras durante o dia todo |
| 8 | Céu nublado | Nuvens atreladas ao relógio |
| 9 | Nuvem e concreto | Nuvem e prédio combinados |
| 10 | Carona | A sombra do carro carrega a criatura |
| 11 | Hora do rush | Vários carros, sincronia |
| 12 | Fim de expediente | Fase final combinando tudo |
| 13–15 | (extra) Noite | Postes de luz, lógica invertida |

**Critério de qualidade das fases:** cada uma tem uma ideia central. A solução cabe em menos de 2 minutos para quem entendeu a ideia, e a primeira tentativa erra de um jeito instrutivo.

---

## 8. Interface e feedback
- **Relógio** sempre visível, com um arco mostrando o sol no céu (ou a lua, à noite).
- **Ao segurar Shift:** destaque visual do modo tempo (vinheta, som de relógio ou de "vento do tempo").
- **Aviso de perigo** na criatura quando a borda toca a luz.
- **Tela de vitória curta**, depois a próxima fase. Seleção de fases desbloqueadas no menu.
- **Tela inicial mínima:** título, Jogar, Fases, Opções (volume, Shift alternado ou segurado, velocidade do tempo).
- **Progresso** salvo em `localStorage`, com leitura e escrita protegidas por try/catch.

---

## 9. Direção de arte — **DEFINIDA; VALIDAÇÃO PENDENTE**

### 9.1 Intenção visual
Um jogo alegre, envolvente e acolhedor, com modelos extremamente simples e low-poly e a sensação de um jogo antigo de quebra-cabeça. O charme deve vir das formas, das cores e da personalidade do mundo, com poucos detalhes por objeto.

O mundo é inventado para servir aos puzzles e à atmosfera desejada. Prédios, árvores, veículos e outros elementos podem ter proporções e aparências próprias, desde que o jogador entenda sua função e as regras permaneçam consistentes. A apresentação não precisa simular a vida real.

Restrições mantidas:
- Não usar arte gerada por IA como base do visual.
- O escopo de arte é pequeno: prédio, árvore, poste, toldo, nuvem, carro, porta, chão/praça, criatura.
- **Requisito nº 1: legibilidade de luz e sombra.** O estilo nunca pode deixar ambígua a fronteira entre luz e sombra.
- Implementar e validar o greybox jogável antes de produzir arte final ou filtros.

### 9.2 Diretrizes de apresentação
| Elemento | Direção definida |
|---|---|
| Modelos | Low-poly extremamente simples, com poucos polígonos, silhuetas claras e detalhes modestos |
| Cores | Predominância de cores quentes para transmitir acolhimento e alegria; a paleta exata será ajustada após o greybox |
| Mundo | Formas, proporções e combinações inventadas, coerentes com os puzzles e com a identidade do jogo |
| Referência retrô | Aparência inspirada em PS1, com tratamento visual leve |
| TV de tubo | Filtro sutil, preservando o conforto visual e a leitura do tabuleiro e da interface |
| Sombras | Contraste suficiente para distinguir imediatamente áreas seguras e iluminadas em todos os horários |

O tratamento retrô deve reforçar o clima acolhedor. A combinação de efeitos e suas intensidades ainda será validada jogando; não está decidido reproduzir todas as limitações técnicas do PS1. Os filtros pertencem à apresentação e não alteram a geometria analítica usada pela jogabilidade.

A câmera definitiva continua pendente. A direção visual definida não escolhe automaticamente entre as alternativas da seção 6.3.

### 9.3 Validação visual (fim da semana 1)
1. Montar a fase 4 em greybox com a mecânica funcionando.
2. Renderizar **a mesma fase** em 2 ou 3 variações dentro da direção definida, ajustando paleta, materiais, luz e intensidade dos filtros por configuração.
3. Capturar um GIF de 5 s de cada uma, com varredura do meio-dia ao fim da tarde.
4. Mostrar a pessoas de fora e perguntar: "Onde a criatura pode andar?" Priorizar a leitura rápida e correta, depois avaliar se o resultado transmite alegria, acolhimento e a sensação de um jogo antigo de quebra-cabeça.
5. Conferir jogando se os filtros preservam a leitura das bordas das sombras, da criatura e da interface.
6. Registrar a paleta, os ajustes e a câmera escolhidos neste documento. Meta de validação: até 09/11.

### 9.4 Fontes de assets (se precisar)
- **Kenney** (kenney.nl): 3D e 2D, CC0, crédito não obrigatório.
- **OpenGameArt** e assets gratuitos do itch.io: conferir a licença de cada pacote.
- **Regra:** uma família de assets só. Misturar autores deixa o jogo incoerente.
- **Modelos 3D por IA** (Meshy, Tripo, Hunyuan 3D, Rodin): a qualidade de objetos estáticos já é razoável, mas são difíceis de manter num estilo consistente, personagens exigem rig e há o rótulo de IA na jam. **Não usar para o visual principal.**

### 9.5 A criatura
Não precisa de modelo 3D. Uma mancha escura com borda suave feita em shader, dois olhos e uma leve deformação ao andar. O derretimento usa partículas ou fumaça e escorre a forma.

A expressão e as animações devem combinar com o tom alegre e acolhedor, mantendo a forma simples e fácil de localizar nas sombras. O aviso de perigo e o derretimento precisam continuar claros dentro desse tom.

---

## 10. Áudio
- **Ambiente que muda com a hora:** pássaros de manhã, cigarras à tarde, grilos ao anoitecer. Com crossfade conforme a hora, o som vira feedback da mecânica.
- **Efeitos:** passos suaves, chiado quando a borda toca a luz, derretimento, vitória, varredura do tempo (tique ou vento).
- **Música:** tema calmo e curto em loop. Opcional: o andamento ou o instrumento muda com a hora.
- **Fontes CC0:** pacotes de áudio da Kenney, Freesound (filtro CC0), OpenGameArt. Composição própria é um diferencial em Audio.

---

## 11. Cronograma (03/11 → 01/12)

| Semana | Datas | Entregas |
|---|---|---|
| 1 | 03–09/11 | Setup (Vite + Three.js + Vitest + repositório público). Relógio e sol. Oclusores (prédio, poste, árvore). Geometria analítica com testes. Movimento, colisão, morte, saída. Carregador de JSON. Overlay de debug. Fases 1–4 em greybox. **Validação da direção visual definida e ajustes de paleta, filtros e câmera até 09/11.** |
| 2 | 10–16/11 | Estilo aplicado. Criatura com shader e efeito de derretimento. Interface (relógio, arco do sol). Toldos, nuvens e carros. Fases 5–8. |
| 3 | 17–23/11 | Fases 9–12. Áudio. Menus, seleção de fase, progresso salvo. **Teste com pessoas de fora**, ajuste de dificuldade e curva. |
| 4 | 24–30/11 | Fases noturnas (só se sobrar tempo) **ou** polimento. Build web, página do itch (capa, GIFs, descrição, declaração de IA). **Envio até 29/11.** 30/11–01/12 ficam de folga. |

**Regra de corte:** se a semana 2 atrasar, as fases noturnas saem do escopo sem discussão. Se a semana 3 atrasar, o jogo fica com 10 fases.

---

## 12. Critérios de aceite (MVP)
- [ ] O jogo roda no navegador (Chrome, Firefox e Edge, desktop) a 60 fps num notebook comum.
- [ ] O jogador entende o objetivo e o Shift na fase 1–2 sem ler texto longo.
- [ ] A sombra visível e a lógica de morte nunca discordam (verificado com o overlay F1).
- [ ] Reiniciar a fase leva menos de 0,5 s.
- [ ] 12 fases completáveis, com curva de dificuldade testada por pelo menos 3 pessoas de fora.
- [ ] Áudio ambiente muda com a hora.
- [ ] Repositório público no GitHub, build HTML5 no itch, envio feito antes de 01/12 18:37 (Brasília).
- [ ] Uso de IA declarado no formulário.

---

## 13. Riscos e mitigações
| Risco | Mitigação |
|---|---|
| A sombra visual diverge da lógica | Geometria analítica como única fonte da verdade (seção 6.1) |
| Prédios escondendo a criatura | Câmera alta, transparência ou corte, contorno visível |
| Puzzles rasos | Introduzir uma ideia por fase; testar com pessoas de fora na semana 3 |
| Sombras infinitas no fim da tarde | `minElev` limitado; limites de horário por fase |
| Parecer com o Schim | Mostrar o controle do sol já na fase 2; capa e GIF da página mostrando o tempo mudando |
| Filtros retrô prejudicarem a leitura ou o conforto | Efeitos leves, ajustáveis e validados jogando após o greybox; priorizar legibilidade (seção 9.3) |
| Escopo das fases noturnas | É meta extra; corte automático pela regra da seção 11 |

---

## 14. Instruções para o Claude Code
1. Começar pela **seção 11, semana 1**. Não trabalhar em arte antes do greybox jogável.
2. `shadow/geometry.js` deve ser **pura** (sem Three.js) e coberta por testes no Vitest: convex hull, projeção direcional, projeção pontual, point-in-polygon e casos de borda (elevação mínima, oclusor flutuante, z ≥ H na luz pontual).
3. Toda constante ajustável fica em `config.js`.
4. O overlay de debug (F1) é obrigatório desde o início: polígonos de sombra, pontos de amostragem da criatura e a hora atual.
5. Fases em JSON em `/levels`, com recarregamento automático.
6. Materiais, luz e filtros devem ser ajustáveis por configuração, para validar variações dentro da direção visual definida (seção 9.3).
7. Ao terminar cada marco, atualizar a seção 15 deste documento.

---

## 15. Registro de decisões
| Data | Decisão |
|---|---|
| 03/11 | Setup inicial: JavaScript com módulos ES, Three.js, Vite e Vitest na raiz, dependências fixas e build com caminhos relativos para HTML5. README e arquivos de contexto idênticos criados; a cena é demonstrativa e a suíte permanece vazia até a primeira mecânica. |
| 03/11 | Escolhido o **Sombra** em vez do jogo do vigia noturno (ver apêndice A) |
| 03/11 | Sem engine; **JavaScript + Three.js**; alvo navegador |
| 03/11 | Jogabilidade baseada em geometria analítica, não no shadow map |
| 03/11 | Sem arte gerada por IA no visual principal |
| 03/11 | Direção visual definida pelo usuário: mundo próprio, alegre, envolvente e acolhedor; modelos extremamente simples e low-poly, predominância de cores quentes e tratamento leve de PS1 e TV de tubo. Realismo não é objetivo. Implementação visual, paleta exata e intensidade dos efeitos aguardam o greybox jogável e a validação da seção 9.3. |
| — | Câmera: de cima e inclinada ou isométrica: **pendente** |
| — | Comportamento do Shift à noite: **pendente** |

---

## Apêndice A — Por que o Sombra e não o "Vigia Noturno"

### Resumo da ideia alternativa
Você é o novo vigia noturno de um lugar isolado; o anterior sumiu. O Shift leva ao "Outro Lado", uma versão distorcida do mesmo lugar. Cada noite dura de 5 a 8 min (de 00:00 às 06:00), com tarefas (gerador, telefone, luzes, portas). No lado normal, um medidor de instabilidade sobe; no Outro Lado, algo caça o jogador. Tinha estrutura de roguelike, com tarefas sorteadas e progressão entre partidas (diário, ferramentas), narrativa contada pelas páginas do diário e uma escolha final com mais de um desfecho.

### Por que ficou em segundo plano
- **Pouca originalidade em relação à própria jam:** a página do Game Off sugere um horror de turno noturno e transitar entre mundos. A ideia é quase a soma de duas sugestões oficiais.
- **Escopo grande para um mês:** roguelike, narrativa, dois mapas, uma criatura com IA, tarefas, progressão e vários finais.
- **Quem vota joga de 5 a 10 minutos** e não chegaria a ver a progressão nem o final.

### Melhorias sugeridas, caso seja retomada
1. **O Outro Lado é a última noite do vigia anterior.** O Shift muda a época, não a dimensão. Ações de um lado deixam marcas no outro, e a escolha final ganha peso.
2. **No Outro Lado o relógio anda para trás.** Ficar lá custa progresso até as 06:00.
3. **O barulho atravessa os lados.** Ações barulhentas no lado normal atraem a criatura para o ponto equivalente do Outro Lado.
4. **Cortes de escopo:** 3 noites fixas em vez de sorteio, um mapa pequeno, 2 finais.
