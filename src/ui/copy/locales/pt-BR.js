// Brazilian Portuguese player-facing copy. Technical F1 diagnostics remain in English.
export default {
  title: 'Half Past Shade',
  interactPrompt: 'Pressione {interact}',
  credits: {
    heading: 'Jogo feito por',
    names: ['Juan Savedra', 'Vitor Savedra'],
    jam: 'Um jogo para: Game Off 2026',
    audioHeading: 'Música e sons',
    musicHeading: 'Música',
    effectsHeading: 'Efeitos sonoros',
    ambienceHeading: 'Ambientes',
    back: 'Voltar ao título',
  },
  gate: {
    eyebrow: 'Uma pequena jornada pela luz e pelo tempo',
    label: 'Iniciar o jogo',
    prompt: 'Clique para jogar',
    hint: 'Teclado e mouse',
  },
  menu: { play: 'Jogar', levels: 'Mapa do castelo', options: 'Opções', profiles: 'Perfis', credits: 'Créditos' },
  profile: {
    slotsTitle: 'Escolha sua sombra',
    slotLabel: 'Espaço {n}',
    emptySlot: 'Espaço vazio',
    newProfile: 'Novo perfil',
    current: 'Atual',
    stagesCompleted: '{done} / {total} fases',
    lastPlayed: 'Última partida em {date}',
    neverPlayed: 'Ainda não jogado',
    select: 'Jogar como {name}',
    delete: 'Excluir',
    deleteAria: 'Excluir perfil do espaço {n}',
    back: 'Voltar',
    createTitle: 'Dê um nome à sua sombra',
    nameLabel: 'Nome',
    nameHint: 'Opcional. Até 16 caracteres.',
    start: 'Começar',
    errors: { 'too-long': 'Use no máximo 16 caracteres.' },
    confirmDeleteTitle: 'Excluir perfil?',
    confirmDeleteBody: '{name} e todo o seu progresso serão apagados. Esta ação não pode ser desfeita.',
    confirmDelete: 'Excluir',
    cancel: 'Cancelar',
    deleted: 'Perfil excluído.',
  },
  announce: { locked: 'Bloqueada', paused: 'Pausado' },
  pause: {
    heading: 'Pausado',
    resume: 'Continuar',
    restart: 'Reiniciar',
    options: 'Opções',
    quitToTitle: 'Menu',
    keyJoin: ' ou ',
  },
  bindings: {
    keys: {
      Escape: 'Esc',
      Space: 'Espaço',
      Enter: 'Enter',
      ShiftLeft: 'Shift esquerdo',
      ShiftRight: 'Shift direito',
      ArrowUp: 'Seta para cima',
      ArrowDown: 'Seta para baixo',
      ArrowLeft: 'Seta para a esquerda',
      ArrowRight: 'Seta para a direita',
    },
    buttons: {},
    axes: {},
    unknownKey: 'Tecla ({code})',
    unknownButton: 'Botão {n}',
    unknownAxis: 'Eixo {n}{direction}',
    unbound: 'Sem atribuição',
  },
  options: {
    remapping: {
      title: 'Mapeamento de controles',
      keyboard: 'Teclado',
      gamepad: 'Controle',
      waiting: 'Pressione uma tecla ou botão; Esc cancela.',
      invalid: 'Esse comando é bloqueado ou reservado.',
      applied: 'Controles atualizados. Comandos em conflito foram trocados quando possível.',
      restore: 'Restaurar padrões',
      confirm: 'Confirmar restauração',
      actions: {
        moveUp: 'Mover para cima',
        moveDown: 'Mover para baixo',
        moveLeft: 'Mover para a esquerda',
        moveRight: 'Mover para a direita',
        timeAdvance: 'Avançar o tempo',
        timeRewind: 'Rebobinar o tempo',
        interact: 'Interagir',
        restart: 'Reiniciar',
        pause: 'Pausar',
        hint: 'Abrir dica',
      },
    },
    title: 'Opções',
    language: 'Idioma',
    back: 'Voltar',
    tabsLabel: 'Categorias de opções',
    tabs: { general: 'Geral', audio: 'Áudio', controls: 'Controles', video: 'Vídeo', accessibility: 'Acessibilidade' },
    savedAutomatically: 'As alterações são salvas automaticamente.',
    bindingAction: 'Ação',
    controlsGroup: 'Controles',
    shiftMode: 'Controle do tempo ({advance} / {rewind})',
    shiftHold: 'Segurar',
    shiftToggle: 'Alternar',
    shiftHoldHint:
      'Segure {advance} para avançar o tempo ou {rewind} para rebobinar. A primeira direção pressionada tem prioridade; solte e pressione a outra para mudar.',
    shiftToggleHint:
      'Pressione {advance} ou {rewind} para mover o tempo nessa direção. Pressione a mesma tecla novamente para parar. Solte a direção pressionada antes de mudar.',
    audioGroup: 'Som',
    masterVolume: 'Volume geral',
    musicVolume: 'Música',
    sfxVolume: 'Efeitos sonoros',
    ambienceVolume: 'Ambiente',
    hintsGroup: 'Dicas',
    hintNotice: 'Aviso de dica',
    hintNoticeHint: 'As dicas estão sempre disponíveis pelo botão Dica durante o jogo.',
    displayGroup: 'Exibição',
    highContrast: 'Sombras de alto contraste',
    crt: 'Filtro CRT',
    on: 'Ativado',
    off: 'Desativado',
    percent: '{value}%',
  },
  levelSelect: {
    profilesLabel: 'Jornadas salvas',
    emptyState: 'Nenhuma jornada salva. Escolha Jogar na tela inicial para começar sua subida.',
    play: 'Jogar',
    playAria: 'Jogar {name}',
    progress: 'Fases concluídas',
    progressCount: '{done} / {total}',
    title: 'A subida',
    subtitle: 'Escolha onde despertar na subida',
    back: 'Voltar',
    stageNumber: 'Fase {number}',
    states: { locked: 'Bloqueada', open: 'Ainda não concluída', cleared: 'Concluída' },
    lockedHint: 'Conclua a fase abaixo para abrir este caminho.',
    mapLabel: 'Mapa do castelo. Use as setas para subir, Enter para começar e Escape para voltar.',
  },
  noWebGL:
    'Não foi possível iniciar a renderização 3D. Verifique se a aceleração de hardware está ativada no navegador.',
  levelLoadFailed: 'Não foi possível carregar esta fase. Recarregue a página.',
  contextLost: 'A renderização parou de responder e não pôde ser restaurada. Recarregue a página.',
  fatalGeneric: 'Algo deu errado. Recarregue a página.',
  graphicsRestoring: 'A renderização foi interrompida. Restaurando…',
  reload: 'Recarregar',
  victory: { heading: 'Fase concluída', continue: 'Continuar', continueHint: 'Enter', announce: 'Fase concluída' },
  story: {
    next: 'Próxima',
    previous: 'Página anterior',
    reveal: 'Mostrar legenda completa',
    finish: 'Continuar a subida',
    back: 'Voltar ao título',
    pageLabel: 'Página {page} de {total}',
    opening: {
      finish: 'Sair da caverna',
      page1: {
        text: 'Até onde a pequena sombrinha podia se lembrar, sua casa era aquela caverna. Era escura, fresca e cheia de pequenas pedrinhas de formato excepcional para não fazer absolutamente nada.',
        image: 'Uma caverna escura e aconchegante onde a pequena sombra e sua família descansam sobre pedras lisas.',
      },
      page2: {
        text: 'Em uma das paredes, havia um desenho antigo que mostrava uma sombra de mãos dadas com um pequeno sol. A lenda dizia que uma sombra abraçada pelo sol não precisaria mais fugir da luz.',
        image: 'Um antigo desenho na caverna de uma sombra e um pequeno sol de mãos dadas, meio escondido sob o musgo.',
      },
      page3: {
        text: 'Enquanto observava a parede, viu um feixe de luz se expandindo ao fundo da caverna e, ao arrancar algumas pedras, se deparou com um céu enorme, uma escadaria de ilhas flutuantes e um castelo grande demais. Definitivamente não era uma ideia comum.',
        image: 'Da boca escura da caverna, a sombra espia ilhas flutuantes que sobem até um castelo altíssimo.',
      },
      page4: {
        text: 'Ao observar o topo, notou um brilho incomum. Parecia que chamava a pequena sombra para ir investigar por conta própria.',
        image:
          'Um sol pequenino acena animado do parapeito mais alto do castelo, quase caindo, enquanto a sombra acena de volta.',
      },
      page5: {
        text: 'Decidida a se aventurar e confirmar se a lenda era verdadeira, ela partiu rumo ao castelo, na esperança de não precisar mais se esconder e conhecer seu novo amigo.',
        image:
          'A pequena sombra dá um passo em direção a um caminho sombreado que sai da caverna, olhando para o castelo distante.',
      },
    },
    chapterOne: {
      page1: {
        text: 'A caverna ficou para trás, e quanto mais a sombrinha anda, mais parece ter chão pela frente nesse castelo antiquado.',
        image: 'A pequena sombra descansa em um patamar abaixo de uma torre ainda mais alta.',
      },
      page2: {
        text: 'Após descansar em um cômodo que viu à sua frente, ao sair pela porta, ela se deparou com um ambiente novo. Agora, a luz da lua estava sob controle e o ambiente havia mudado.',
        image: 'A sombra se esconde atrás da alvenaria enquanto o luar alcança o chão.',
      },
      page3: {
        text: 'Os bancos que ela utilizava para se sentar agora haviam sido barrados por lampiões e outras fontes de luz.',
        image: 'Um lampião quente ilumina exatamente o lugar que a sombra escolheu para descansar.',
      },
      page4: {
        text: 'O caminho continua dependendo do céu, mas agora com obstáculos artificiais de luz pelo caminho.',
        image: 'A sombra estuda um caminho abrigado ao redor de um lampião aceso.',
      },
      page5: {
        text: 'A nossa sombra ainda não havia desistido. Ela sabia que o prêmio maior estava por vir.',
        image: 'A sombra dá um pequeno aceno determinado para a próxima parte do castelo.',
      },
    },
    ending: {
      finish: 'Caminhar ao sol',
      page1: {
        text: 'Você finalmente chegou ao topo, e a lenda era real! O sol está à sua espera para formar uma bela dupla.',
        image:
          'A pequena sombra alcança o sol amigo, todo contente, no cume, com o castelo alto se erguendo atrás deles.',
      },
      page2: {
        text: 'Um toque do sol e a sombra já se torna capaz de andar sobre qualquer superfície iluminada.',
        image: 'A sombra testa a luz do sol com um pé e depois passeia com uma calma exagerada.',
      },
      page3: {
        text: 'Você não foi o único vencedor. Afinal, o sol também encontrou um outro amigo após anos e anos sozinho.',
        image: 'Um eco simples do desenho da caverna, agora com os dois novos amigos lado a lado.',
      },
      page4: {
        text: 'A próxima caminhada deles não precisa mais de telhados. Qual será o próximo destino desses dois novos amigos?',
        image:
          'A dupla encara um pequeno caminho ensolarado enquanto um abrigo portátil fica esquecido ali perto, só por garantia.',
      },
    },
  },
  transition: { stageNumber: 'Fase {n}' },
  clock: { label: 'Relógio do sol e da lua', window: 'Horário permitido: de {from} a {to}' },
  hints: {
    available: 'Dica disponível',
    availableAria: 'Dica disponível. Abra Dica para ler.',
    openHint: 'Abrir dica',
    title: 'Dica',
    intro: 'Precisa de uma ajudinha nesta fase?',
    levelLabel: { vague: 'Uma pequena orientação', direct: 'Uma dica mais clara' },
    revealFirst: 'Mostrar uma dica',
    revealDirect: 'Mostrar uma dica mais clara',
    allShown: 'Estas são todas as dicas desta fase.',
    none: 'Esta fase não tem dicas.',
    back: 'Voltar',
  },
  rewindCard: {
    label: 'Lição sobre o tempo',
    mark: '↺',
    title: 'Volte o dia',
    text: 'Perdeu o portão? Segure {timeRewind} para rebobinar o tempo.',
    toggleText: 'Perdeu o portão? Pressione {timeRewind} para rebobinar o tempo. Pressione novamente para parar.',
  },
  save: {
    memoryOnly: 'O progresso não será salvo neste navegador.',
    newerVersion: 'Este save é de uma versão mais recente do jogo. O progresso não será salvo.',
    corruptReset: 'Não foi possível ler os dados salvos. Eles foram redefinidos.',
    recoveredBackup: 'Os dados salvos foram restaurados de um backup.',
  },
  ending: {
    reunionCard: 'O sol agora é seu amigo.',
    skipHint: 'Pressione {key} para pular',
    reunionLive: 'O pequeno sol desce para encontrar você.',
    departureLive: 'A sombra e o sol pulam juntos da torre. A seguir, os créditos.',
  },
  stages: {
    'leaving-the-cave': {
      name: 'Saindo da caverna',
      chapter: 'CAPÍTULO I · A CAVERNA',
      area: 'Fique no escuro. A luz do sol lá fora é perigosa.',
      canvas:
        'Uma caverna aconchegante se abre para uma clareira na floresta. Saia pela boca da caverna e siga a sombra contínua das árvores e dos arbustos até a trilha da floresta. Use WASD ou as setas para mover. A câmera é fixa.',
      hints: [
        'O chão escuro é seguro. O chão claro, não.',
        'Saia pela boca da caverna e fique nas sombras das árvores e dos arbustos até alcançar a trilha da floresta.',
      ],
    },
    'crossing-the-forest': {
      name: 'Atravessando a floresta',
      chapter: 'CAPÍTULO I · A FLORESTA',
      area: 'O sol bloqueia o caminho. Veja até onde as sombras chegam.',
      canvas:
        'Um pequeno abrigo de pedra está de frente para uma clareira ensolarada. Fique sob a pedra e avance o tempo até as sombras das árvores e dos arbustos se conectarem pela clareira, depois caminhe até a trilha da floresta. Use WASD ou as setas para mover e segure Shift esquerdo para avançar o tempo. A câmera é fixa.',
      hints: [
        'As sombras das árvores podem alcançar mais longe conforme o sol se move.',
        'Fique sob a pedra, segure {timeAdvance} até um caminho escuro alcançar o outro lado, depois solte e atravesse.',
      ],
    },
    'reaching-the-castle': {
      name: 'Chegando ao castelo',
      chapter: 'CAPÍTULO I · O PORTÃO DO CASTELO',
      area: 'A hora certa depende de onde você está.',
      canvas:
        'A borda da floresta leva a um abrigo de descanso e a um portão em arco do castelo. Avance o tempo para chegar ao abrigo e, lá dentro, volte o tempo para abrir o caminho sombreado até o portão. Use WASD ou as setas para mover, segure Shift esquerdo para avançar o tempo e Shift direito para voltar. A câmera é fixa.',
      hints: [
        'Uma sombra que ajuda aqui pode não ajudar ali.',
        'Segure {timeAdvance} até a sombra alcançar o abrigo do meio e entre. Fique lá, segure {timeRewind} até uma hora anterior e siga a nova sombra até o portão.',
      ],
    },
    'service-courtyard': {
      name: 'O pátio de serviço',
      chapter: 'CAPÍTULO I · O CASTELO',
      area: 'Chegue primeiro ao portão. Depois encontre a hora em que ele abre.',
      canvas:
        'Um pátio de serviço do castelo com uma torre alta, um recuo coberto ao lado de um portcullis fechado e uma passagem coberta depois dele. Siga a sombra da torre até o recuo, avance o tempo até o portcullis subir e atravesse. Use WASD ou as setas para mover e segure Shift esquerdo para avançar o tempo. A câmera é fixa.',
      hints: [
        'Chegue perto do portão antes de procurar a hora em que ele abre.',
        'Siga a sombra da torre até o recuo coberto ao lado do portão. Fique lá dentro, segure {timeAdvance} até as grades subirem, depois solte e atravesse.',
      ],
    },
    'two-gate-gallery': {
      name: 'A galeria dos dois portões',
      chapter: 'CAPÍTULO I · O CASTELO',
      area: 'Dois portões. Duas horas diferentes.',
      canvas:
        'Uma galeria de pedra coberta em L, com dois portcullis e uma sala da guarda entre eles. Avance o tempo para passar pelo primeiro portão, pare na sala da guarda e volte o tempo para passar pelo segundo. Use WASD ou as setas para mover, segure Shift esquerdo para avançar o tempo e Shift direito para voltar. A câmera é fixa.',
      hints: [
        'Pelo visto, os dois guardas seguem horários diferentes.',
        'Segure {timeAdvance} até o primeiro portão abrir e entre na sala da guarda. Fique lá, segure {timeRewind} até o segundo portão abrir e atravesse.',
      ],
    },
    'awning-terrace': {
      name: 'O terraço dos toldos',
      chapter: 'CAPÍTULO I · O CASTELO',
      area: 'O tecido leva sombra aonde a pedra não leva.',
      canvas:
        'Um terraço pavimentado do castelo com três abrigos cobertos e dois toldos retráteis na fachada norte. Avance o tempo até o primeiro toldo sombrear o caminho para o abrigo do meio e avance de novo para o segundo toldo. Use WASD ou as setas para mover e segure Shift esquerdo para avançar o tempo. A câmera é fixa.',
      hints: [
        'O tecido leva sombra aonde a pedra não leva.',
        'Segure {timeAdvance} até a sombra do primeiro toldo alcançar o abrigo do meio e caminhe até lá. Fique dentro e segure {timeAdvance} de novo até o segundo toldo sombrear o caminho para a saída.',
      ],
    },
    'court-of-two-hours': {
      name: 'O pátio das duas horas',
      chapter: 'CAPÍTULO I · O CASTELO',
      area: 'Um portão aberto ainda precisa de um caminho sombreado.',
      canvas:
        'Um pátio dividido do castelo com dois portcullis, dois toldos e um alojamento coberto na curva. Alinhe o primeiro portão com seu toldo em uma hora posterior, atravesse até o alojamento e volte o tempo para alinhar o segundo par. Use WASD ou as setas para mover, segure Shift esquerdo para avançar o tempo e Shift direito para voltar. A câmera é fixa.',
      hints: [
        'Um portão aberto ainda precisa de um caminho sombreado.',
        'Segure {timeAdvance} até o primeiro toldo e a parede baixa sombrearem o caminho pelo portão aberto e entre no alojamento. Fique lá, segure {timeRewind} até o segundo toldo e o portão se alinharem e caminhe até a saída.',
      ],
    },
    'three-window-gallery': {
      name: 'A galeria das três janelas',
      chapter: 'CAPÍTULO I · O CASTELO',
      area: 'A hora segura muda de uma sala para outra.',
      canvas:
        'Uma galeria coberta e sinuosa com três janelas de veneziana e duas salas de descanso abrigadas. Avance o tempo para a primeira janela, volte para a segunda e avance de novo para a terceira. Use WASD ou as setas para mover, segure Shift esquerdo para avançar o tempo e Shift direito para voltar. A câmera é fixa.',
      hints: [
        'A hora segura muda de uma sala para outra.',
        'Segure {timeAdvance} até a primeira veneziana fechar e caminhe até o primeiro descanso. Segure {timeRewind} para a segunda veneziana e siga até o próximo descanso. Depois segure {timeAdvance} além das duas para a terceira.',
      ],
    },
    'two-window-hall': {
      name: 'O salão das duas janelas',
      chapter: 'CAPÍTULO I · O CASTELO',
      area: 'Janelas podem deixar o perigo entrar em uma sala confortável.',
      canvas:
        'Um salão fechado de pedra com duas janelas de veneziana, um recesso abrigado e um portcullis antes da saída. Avance o tempo até a primeira veneziana fechar, atravesse até o recesso e avance até a segunda veneziana fechar enquanto o portão está aberto. Use WASD ou as setas para mover e segure Shift esquerdo para avançar o tempo. A câmera é fixa.',
      hints: [
        'Janelas podem deixar o perigo entrar em uma sala confortável.',
        'Segure {timeAdvance} até a primeira veneziana fechar e caminhe até o recesso. Fique lá e segure {timeAdvance} até a segunda veneziana estar fechada e o portão ainda aberto.',
      ],
    },
    'clockwork-keep': {
      name: 'A torre do relógio',
      chapter: 'CAPÍTULO I · A TORRE',
      area: 'Cada sala guarda a sua própria hora.',
      canvas:
        'Uma longa torre do castelo com quatro setores de portões, toldos e janelas de veneziana, ligados por três descansos abrigados. A câmera segue a criatura. Avance o tempo para o pátio externo, volte para o salão da guarda, avance de novo para a loggia e volte outra vez para o salão interno. Use WASD ou as setas para mover, segure Shift esquerdo para avançar o tempo e Shift direito para voltar.',
      hints: [
        'Cada sala guarda a sua própria hora. Planeje do abrigo antes de sair.',
        'Segure {timeAdvance} para o pátio externo e depois {timeRewind} para o salão da guarda. No alojamento, segure {timeAdvance} para a loggia e, na última alcova, segure {timeRewind} para o salão interno.',
      ],
    },
    'moonlit-terrace': {
      name: 'O terraço ao luar',
      chapter: 'CAPÍTULO II · O TERRAÇO',
      area: 'As torres de vigia guardam as pistas do luar.',
      canvas:
        'Um longo terraço do castelo com três setores sobre o vazio, ligados por um pórtico coberto, dois patamares cobertos e um pórtico de saída, com uma torre de vigia acima de cada pista aberta. A câmera segue a criatura. A lua é tão mortal quanto o sol. Avance o tempo além do pôr do sol até as sombras de lua das torres cobrirem as pistas e então percorra as três com o tempo parado. Use WASD ou as setas para mover, segure Shift esquerdo para avançar o tempo e Shift direito para voltar.',
      hints: [
        'Depois do pôr do sol, a lua nasce e também queima. Observe onde caem as sombras das torres de vigia.',
        'No pórtico, segure {timeAdvance} um pouco além do pôr do sol até a sombra da torre cobrir a pista inteira. Depois solte e siga as três pistas sombreadas pelos dois patamares. O chão escuro ao lado das sombras não é seguro; se passar da hora, segure {timeRewind} dentro de um patamar.',
      ],
    },
    'court-of-sun-and-moon': {
      name: 'A corte do sol e da lua',
      chapter: 'CAPÍTULO II · A CORTE',
      area: 'Cada torre guarda a sua corte na sua própria hora.',
      canvas:
        'Uma corte do castelo com três setores sobre o vazio, ligados por um pórtico coberto, dois recessos cobertos e um pórtico de saída, com uma torre ao lado de cada travessia aberta. A câmera segue a criatura. A lua é tão mortal quanto o sol. Cada travessia é sombreada pela sua própria torre em uma hora diferente: a primeira pelo sol do fim da tarde, a segunda pela lua depois do pôr do sol e a terceira por um sol de tarde mais cedo. Use WASD ou as setas para mover, segure Shift esquerdo para avançar o tempo e Shift direito para voltar.',
      hints: [
        'Uma hora segura para uma corte pode ser a hora errada para a próxima. Observe a sombra de cada torre a partir do abrigo onde você está.',
        'No pórtico, segure {timeAdvance} até o sol do fim da tarde estender a sombra da primeira torre pela pista. No primeiro recesso, segure {timeAdvance} além do pôr do sol até a sombra da lua cobrir a segunda pista. No segundo recesso, segure {timeRewind} de volta à tarde mais cedo até a sombra do torreão alcançar a saída.',
      ],
    },
    'lamplit-court': {
      name: 'A corte do lampião',
      chapter: 'CAPÍTULO II · A CORTE',
      area: 'Um lampião mantém a saída iluminada até você apagá-lo.',
      canvas:
        'Uma rota de serviço do castelo com três setores sobre o vazio, ligados por um pórtico coberto, dois patamares cobertos, um nicho coberto do interruptor e um pórtico de saída, com torres ao lado de cada travessia aberta. A câmera segue a criatura. A lua é tão mortal quanto o sol, e o lampião aceso ao lado do nicho também. Um pilar alto protege o nicho do lampião. Apague o lampião a partir do nicho e espere as sombras da lua das últimas torres alcançarem a saída. Use WASD ou as setas para mover, segure Shift esquerdo para avançar o tempo, Shift direito para voltar e use a ação de interagir perto do lampião para acioná-lo.',
      hints: [
        'O pilar ao lado do lampião projeta uma sombra que o lampião não alcança. Fique nela para alcançar o lampião com segurança.',
        'No pórtico, segure {timeAdvance} até as sombras da lua das primeiras torres alcançarem o nicho. Atrás do pilar, solte o tempo e pressione {interact} para apagar o lampião. Depois segure {timeAdvance} até as últimas torres sombrearem as pistas até a saída.',
      ],
    },
    'moonlit-awning-walk': {
      name: 'A caminhada do toldo ao luar',
      chapter: 'CAPÍTULO II · A CORTE',
      area: 'Dois toldos se abrem em suas próprias horas: um de dia, outro ao luar.',
      canvas:
        'Uma caminhada de serviço do castelo com quatro setores sobre o vazio, ligados por um pórtico coberto, um abrigo coberto do terraço, um alojamento de serviço coberto, um abrigo de vigia coberto e uma saída coberta. Dois toldos listrados pendem de fachadas ao longo dos pátios abertos, e duas torres altas vigiam o terraço e o pátio de vigia. A câmera segue a criatura. A lua é tão mortal quanto o sol. Atravesse o pátio de suprimentos sob a sombra do primeiro toldo de dia, o terraço da lua na sombra da torre do terraço mais tarde à noite, a passagem de serviço sob a sombra da lua do segundo toldo em uma hora anterior da noite e, por último, o pátio de vigia na sombra da torre de vigia. Use WASD ou as setas para mover, segure Shift esquerdo para avançar o tempo e Shift direito para voltar.',
      hints: [
        'O segundo toldo só se abre no começo da noite, e essa hora já passou quando você atravessa o terraço da lua. Você pode voltar o tempo dentro do alojamento de serviço.',
        'No pórtico, segure {timeAdvance} até o primeiro toldo sombrear o pátio de suprimentos. No abrigo do terraço, segure {timeAdvance} depois do pôr do sol até a sombra da torre alcançar o alojamento. No alojamento, segure {timeRewind} até uma hora anterior da noite, quando o segundo toldo sombreia a passagem de serviço. No abrigo de vigia, segure {timeAdvance} até a torre de vigia sombrear o caminho até a saída.',
      ],
    },
    'night-market-gates': {
      name: 'Os portões do mercado noturno',
      chapter: 'CAPÍTULO II · A CORTE',
      area: 'Dois toldos e dois portões se abrem em suas próprias horas da noite.',
      canvas:
        'Um mercado noturno do castelo com quatro setores sobre o vazio, ligados por um pórtico coberto, uma casa de guarda coberta, um abrigo de serviço coberto, um alojamento do portão coberto e uma saída coberta. Dois toldos listrados pendem de fachadas ao longo dos pátios do mercado, um portcullis fecha cada casa de portão, e duas torres altas vigiam o pátio junto à muralha e a passagem da muralha até a saída. A câmera segue a criatura. A lua é tão mortal quanto o sol. Atravesse o pátio do mercado sob a sombra da lua do primeiro toldo enquanto o portão do mercado está aberto, o pátio junto à muralha na sombra da torre da muralha em uma hora anterior da noite, o pátio interno do mercado sob a sombra da lua do segundo toldo enquanto o portão interno está aberto, tarde da noite, e a passagem da muralha na sombra da torre da saída em uma hora intermediária. Use WASD ou as setas para mover, segure Shift esquerdo para avançar o tempo e Shift direito para voltar.',
      hints: [
        'Um portão aberto não basta: o pátio também precisa estar na sombra. Cada toldo sombreia o seu pátio só enquanto o seu portão está aberto, e as sombras das torres vêm em horas anteriores. Mude o tempo só dentro dos abrigos cobertos.',
        'No pórtico, segure {timeAdvance} até tarde da noite, quando o toldo do mercado sombreia o pátio e o portão do mercado está aberto. Na casa de guarda, segure {timeRewind} até uma hora anterior da noite, quando a torre da muralha sombreia o pátio junto à muralha. No abrigo de serviço, segure {timeAdvance} até mais tarde do que antes, quando o toldo interno sombreia o pátio interno e o portão interno está aberto. No alojamento do portão, segure {timeRewind} até uma hora intermediária, quando a torre da saída sombreia o caminho até a saída.',
      ],
    },
    'hall-of-sun-and-moon': {
      name: 'O salão do sol e da lua',
      chapter: 'CAPÍTULO II · A CORTE',
      area: 'Duas janelas encaram a luz do poente; suas venezianas fecham em suas próprias horas.',
      canvas:
        'Um interior do castelo com três setores sobre o vazio: um vestíbulo coberto, uma longa galeria solar com uma janela a oeste, um alojamento coberto, uma longa galeria noturna com outra janela a oeste, um abrigo de vigia coberto e fundo, um pátio de vigia aberto ao lado de uma torre alta e uma saída coberta. Um portcullis fecha a porta do fundo de cada galeria. A câmera segue a criatura. A lua é tão mortal quanto o sol, e os dois brilham pelas janelas. Atravesse a galeria solar enquanto a sua veneziana está fechada e o seu portão está aberto à tarde, atravesse a galeria noturna enquanto a sua veneziana está fechada e o seu portão está aberto depois do pôr do sol, e então atravesse o pátio de vigia na sombra da lua da torre, mais tarde da noite. Use WASD ou as setas para mover, segure Shift esquerdo para avançar o tempo e Shift direito para voltar.',
      hints: [
        'As janelas nunca escurecem sozinhas: depois do pôr do sol, a lua também brilha por elas. Cada galeria só é segura enquanto a sua veneziana está fechada, e o seu portão precisa estar aberto ao mesmo tempo.',
        'No vestíbulo, segure {timeAdvance} até a veneziana da galeria solar fechar e o seu portão abrir, e então atravesse. No alojamento, segure {timeAdvance} além do pôr do sol até a veneziana da galeria noturna fechar e o seu portão abrir, e então atravesse. No abrigo de vigia, segure {timeAdvance} um pouco mais, até a sombra da lua da torre de vigia cruzar o pátio até a saída.',
      ],
    },
    'upper-service-rooms': {
      name: 'As salas de serviço superiores',
      chapter: 'CAPÍTULO II · A CORTE',
      area: 'Dois moinhos, um lençol e uma veneziana dão sombra cada um em sua hora.',
      canvas:
        'Uma rota do castelo com quatro setores sobre o vazio: uma varanda coberta ao lado de um patamar sob um alto moinho de poste, um alojamento coberto, um terraço de roupa de cama sob um lençol que se desenrola da casa de roupa, uma sala do interruptor com um pilar alto ao lado de um lampião aceso, uma galeria de serviço com uma janela e uma abertura com veneziana, um portcullis, uma sala de vigia coberta, um pátio ao lado de um segundo moinho e uma saída coberta. A câmera segue a criatura. A lua é tão mortal quanto o sol, e o lampião aceso também. Avance o tempo até um par deitado de velas do primeiro moinho sombrear o patamar, até o lençol sombrear o terraço e, depois do pôr do sol, até a veneziana fechar e o portão abrir; apague o lampião atrás do pilar e então avance até um par de velas ficar deitado e sombrear o pátio. Use WASD ou as setas para mover, segure Shift esquerdo para avançar o tempo, segure Shift direito para voltar e use a ação de interagir perto do lampião para acendê-lo ou apagá-lo.',
      hints: [
        'As sombras das velas dos dois moinhos só se movem enquanto o tempo se move. Quando você para o relógio, elas param junto.',
        'Segure {timeAdvance} na varanda até um par deitado de velas sombrear o patamar, no alojamento até o lençol sombrear o terraço e, na sala do interruptor, além do pôr do sol até a veneziana fechar e o portão abrir. Solte o tempo atrás do pilar e aperte {interact} para apagar o lampião; depois, na sala de vigia, segure {timeAdvance} até um par de velas deitado sombrear o pátio.',
      ],
    },
    'royal-service-suite': {
      name: 'A suíte de serviço real',
      chapter: 'CAPÍTULO II · A CORTE',
      area: 'Lençóis, venezianas, portões e dois moinhos precisam se alinhar, e uma luz pode voltar a acender sem perigo.',
      canvas:
        'Uma rota do castelo com quatro setores sobre o vazio: uma varanda coberta, um terraço de suprimentos sob um lençol que se desenrola da casa de suprimentos, uma galeria solar com uma janela de veneziana e um portcullis, uma sala do interruptor com um pilar alto ao lado de um lampião aceso, um patamar sob um moinho de poste gigante, um alojamento de roupa coberto, um terraço de roupa sob um segundo lençol, uma galeria lunar com uma janela de veneziana e um segundo portcullis, uma sala de vigia coberta, um pátio ao lado de um segundo moinho e uma saída coberta. A câmera segue a criatura. A lua é tão mortal quanto o sol, e o lampião aceso também. Avance o tempo até o lençol, a veneziana fechada e o portão aberto se alinharem; avance além do pôr do sol até a sombra lunar de um par deitado de velas do moinho gigante se estender pelo patamar e apague o lampião atrás do pilar; no alojamento, volte o tempo até o segundo lençol, a veneziana e o portão se alinharem, deixando o lampião reacender atrás de você; depois avance até um par de velas ficar deitado sobre o pátio. Use WASD ou as setas para mover, segure Shift esquerdo para avançar o tempo, segure Shift direito para voltar e use a ação de interagir perto do lampião para acendê-lo ou apagá-lo.',
      hints: [
        'Uma luz que você apagou volta a acender se você voltar o tempo para antes de apagá-la. Quando essa luz já ficou bem para trás, deixá-la acender de novo não faz mal.',
        'Segure {timeAdvance} na varanda até o lençol sombrear o terraço, a veneziana fechar e o portão abrir. Na sala do interruptor, segure {timeAdvance} além do pôr do sol até a sombra lunar de um par deitado de velas do moinho gigante se estender pelo patamar; solte o tempo atrás do pilar e aperte {interact}. No alojamento de roupa, segure {timeRewind} até o segundo lençol, a veneziana e o portão se alinharem de novo; o lampião reacende atrás de você. Na sala de vigia, segure {timeAdvance} até um par de velas deitado sombrear o pátio.',
      ],
    },
    'royal-observatory': {
      name: 'O observatório real',
      chapter: 'CAPÍTULO II · A CORTE',
      area: 'Dois lampiões, dois lençóis, duas venezianas, dois portões, dois moinhos e a aurora: volte o tempo só até onde as luzes que precisam ficar apagadas permitem.',
      canvas:
        'Uma rota do castelo com cinco setores sobre o vazio, da noite à aurora: uma varanda coberta, um patamar abaixo de um moinho alto, uma câmara alta com uma janela de veneziana e um portcullis, uma sala do interruptor com um pilar alto ao lado de um lampião aceso, uma loggia de secagem sob um lençol que se desenrola da casa de secagem, um alojamento de secagem coberto, uma passagem ao lado de um segundo moinho, uma galeria alta do moinho com uma janela de veneziana e um segundo portcullis, uma segunda sala do interruptor com seu próprio pilar e lampião aceso, um passadiço sob um segundo lençol, um alojamento da aurora coberto, um pátio solar ao lado de um torreão baixo e uma saída coberta. A câmera segue a criatura. A lua é tão mortal quanto o sol, e os lampiões acesos também. Avance o tempo até a sombra lunar das velas do primeiro moinho, a veneziana fechada e o portão aberto se alinharem; volte o tempo até o lençol de secagem se desenrolar e apague o primeiro lampião atrás do pilar; avance até um par de velas deitado, a segunda veneziana fechada e o segundo portão aberto se alinharem; volte o tempo até o lençol do passadiço se desenrolar, ainda depois de o primeiro lampião ter sido apagado, e apague o segundo lampião atrás do pilar; depois avance além do nascer do sol até a sombra longa do torreão atravessar o pátio. Use WASD ou as setas para mover, segure Shift esquerdo para avançar o tempo, segure Shift direito para voltar e use a ação de interagir perto de um lampião para acendê-lo ou apagá-lo.',
      hints: [
        'Uma luz que você apagou volta a acender se você voltar o tempo para antes de apagá-la. Escolha primeiro a hora de que a travessia precisa e só então apague a luz dela.',
        'Segure {timeAdvance} na varanda até a sombra lunar das velas do primeiro moinho se estender pelo patamar, a veneziana fechar e o portão abrir. Na primeira sala do interruptor, segure {timeRewind} até o lençol de secagem se desenrolar; solte o tempo atrás do pilar e aperte {interact}. No alojamento de secagem, segure {timeAdvance} até um par de velas deitado sombrear a passagem e a segunda veneziana e o segundo portão se alinharem. Na segunda sala do interruptor, segure {timeRewind} até o lençol do passadiço se desenrolar; essa hora ainda é depois de o primeiro lampião ter sido apagado, então ele continua apagado. Solte o tempo atrás do pilar e aperte {interact}. No alojamento da aurora, segure {timeAdvance} além do nascer do sol até a sombra longa do torreão atravessar o pátio.',
      ],
    },
    'crown-keep': {
      name: 'A fortaleza da coroa',
      chapter: 'CAPÍTULO II · O CUME',
      area: 'Todas as luzes e todos os mecanismos do castelo, entre o fim da noite e a manhã: apague cada lampião e depois volte o tempo atrás dele.',
      canvas:
        'O cume do castelo em seis setores sobre o vazio, do fim da noite à manhã: uma varanda coberta, um patamar abaixo de um moinho alto, uma câmara ao luar com uma janela de veneziana e um portcullis, uma sala do interruptor com um pilar alto ao lado de um lampião aceso, um terraço de secagem sob um lençol que se desenrola da casa de secagem, um alojamento de secagem coberto, um pátio ao lado de um segundo moinho, uma galeria ao luar com uma janela de veneziana e um segundo portcullis, uma segunda sala do interruptor com seu próprio pilar e lampião aceso, um passadiço sob um segundo lençol, um alojamento da aurora coberto, uma ameia em direção ao torreão da lua, um longo pórtico coberto do cume, um pátio do nascer do sol ao lado do torreão do sol e um pátio coberto do encontro. A câmera segue a criatura. A lua é tão mortal quanto o sol, e os lampiões acesos também. Avance o tempo até a sombra lunar das velas do primeiro moinho, a veneziana fechada e o portão aberto se alinharem; avance além do nascer do sol até o lençol de secagem se desenrolar e apague o primeiro lampião atrás do pilar; no alojamento de secagem, volte o tempo para a noite até um par de velas deitado, a segunda veneziana fechada e o segundo portão aberto se alinharem; avance além do nascer do sol até o lençol do passadiço se desenrolar e apague o segundo lampião atrás do pilar; no alojamento da aurora, volte o tempo para a noite até a sombra longa do torreão da lua se estender pela ameia; depois avance além do nascer do sol até a sombra do torreão do sol atravessar o pátio. Use WASD ou as setas para mover, segure Shift esquerdo para avançar o tempo, segure Shift direito para voltar e use a ação de interagir perto de um lampião para acendê-lo ou apagá-lo.',
      hints: [
        'Um lampião que você apagou volta a acender se você voltar o tempo para antes de apagá-lo, então deixe-o bem para trás primeiro. De um abrigo fora da luz dele, voltar o tempo para antes do interruptor é seguro.',
        'Segure {timeAdvance} na varanda até a sombra lunar das velas do primeiro moinho se estender pelo patamar, a veneziana fechar e o portão abrir. Na primeira sala do interruptor, segure {timeAdvance} além do nascer do sol até o lençol de secagem se desenrolar; solte o tempo atrás do pilar e aperte {interact}. No alojamento de secagem, segure {timeRewind} para a noite até um par de velas deitado sombrear o pátio do moinho e a segunda veneziana e o segundo portão se alinharem. Na segunda sala do interruptor, segure {timeAdvance} além do nascer do sol até o lençol do passadiço se desenrolar; solte o tempo atrás do pilar e aperte {interact}. No alojamento da aurora, segure {timeRewind} até a sombra longa do torreão da lua se estender pela ameia. No pórtico do cume, segure {timeAdvance} além do nascer do sol até a sombra do torreão do sol atravessar o pátio.',
      ],
    },
  },
};
