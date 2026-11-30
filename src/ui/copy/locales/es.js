// Spanish player-facing copy. Technical F1 diagnostics remain in English.
export default {
  title: 'Half Past Shade',
  interactPrompt: 'Pulsa {interact}',
  credits: {
    heading: 'Jogo feito por',
    names: ['Juan Savedra', 'Vitor Savedra'],
    jam: 'Un juego para: Game Off 2026',
    audioHeading: 'Música y sonidos',
    musicHeading: 'Música',
    effectsHeading: 'Efectos de sonido',
    ambienceHeading: 'Ambientes',
    back: 'Volver al título',
  },
  gate: {
    eyebrow: 'Un pequeño viaje por la luz y el tiempo',
    label: 'Iniciar el juego',
    prompt: 'Haz clic para jugar',
    hint: 'Teclado y ratón',
  },
  menu: { play: 'Jugar', levels: 'Mapa del castillo', options: 'Opciones', profiles: 'Perfiles', credits: 'Créditos' },
  profile: {
    slotsTitle: 'Elige tu sombra',
    slotLabel: 'Espacio {n}',
    emptySlot: 'Espacio vacío',
    newProfile: 'Nuevo perfil',
    current: 'Actual',
    stagesCompleted: '{done} / {total} niveles',
    lastPlayed: 'Última partida: {date}',
    neverPlayed: 'Sin jugar todavía',
    select: 'Jugar como {name}',
    delete: 'Eliminar',
    deleteAria: 'Eliminar el perfil del espacio {n}',
    back: 'Volver',
    createTitle: 'Dale un nombre a tu sombra',
    nameLabel: 'Nombre',
    nameHint: 'Opcional. Hasta 16 caracteres.',
    start: 'Empezar',
    errors: { 'too-long': 'Usa un máximo de 16 caracteres.' },
    confirmDeleteTitle: '¿Eliminar el perfil?',
    confirmDeleteBody: 'Se eliminarán {name} y todo su progreso. Esta acción no se puede deshacer.',
    confirmDelete: 'Eliminar',
    cancel: 'Cancelar',
    deleted: 'Perfil eliminado.',
  },
  announce: { locked: 'Bloqueado', paused: 'En pausa' },
  pause: {
    heading: 'En pausa',
    resume: 'Continuar',
    restart: 'Reiniciar',
    options: 'Opciones',
    quitToTitle: 'Menú',
    keyJoin: ' o ',
  },
  bindings: {
    keys: {
      Escape: 'Esc',
      Space: 'Espacio',
      Enter: 'Enter',
      ShiftLeft: 'Mayús izquierda',
      ShiftRight: 'Mayús derecha',
      ArrowUp: 'Flecha arriba',
      ArrowDown: 'Flecha abajo',
      ArrowLeft: 'Flecha izquierda',
      ArrowRight: 'Flecha derecha',
    },
    buttons: {},
    axes: {},
    unknownKey: 'Tecla ({code})',
    unknownButton: 'Botón {n}',
    unknownAxis: 'Eje {n}{direction}',
    unbound: 'Sin asignar',
  },
  options: {
    remapping: {
      title: 'Asignación de controles',
      keyboard: 'Teclado',
      gamepad: 'Mando',
      waiting: 'Pulsa una tecla o un botón; Esc cancela.',
      invalid: 'Ese control está bloqueado o reservado.',
      applied: 'Controles actualizados. Se intercambiaron los controles en conflicto cuando fue posible.',
      restore: 'Restaurar valores',
      confirm: 'Confirmar restauración',
      actions: {
        moveUp: 'Mover hacia arriba',
        moveDown: 'Mover hacia abajo',
        moveLeft: 'Mover a la izquierda',
        moveRight: 'Mover a la derecha',
        timeAdvance: 'Avanzar el tiempo',
        timeRewind: 'Retroceder el tiempo',
        interact: 'Interactuar',
        restart: 'Reiniciar',
        pause: 'Pausar',
        hint: 'Abrir pista',
      },
    },
    title: 'Opciones',
    language: 'Idioma',
    back: 'Volver',
    tabsLabel: 'Categorías de opciones',
    tabs: { general: 'General', audio: 'Audio', controls: 'Controles', video: 'Vídeo', accessibility: 'Accesibilidad' },
    savedAutomatically: 'Los cambios se guardan automáticamente.',
    bindingAction: 'Acción',
    controlsGroup: 'Controles',
    shiftMode: 'Control del tiempo ({advance} / {rewind})',
    shiftHold: 'Mantener',
    shiftToggle: 'Alternar',
    shiftHoldHint:
      'Mantén {advance} para avanzar el tiempo o {rewind} para retroceder. La primera dirección pulsada tiene prioridad; suéltala y pulsa la otra para cambiar.',
    shiftToggleHint:
      'Pulsa {advance} o {rewind} para mover el tiempo en esa dirección. Pulsa la misma tecla otra vez para parar. Suelta la dirección pulsada antes de cambiar.',
    audioGroup: 'Sonido',
    masterVolume: 'Volumen general',
    musicVolume: 'Música',
    sfxVolume: 'Efectos de sonido',
    ambienceVolume: 'Ambiente',
    hintsGroup: 'Pistas',
    hintNotice: 'Aviso de pista',
    hintNoticeHint: 'Las pistas siempre están disponibles con el botón Pista durante el juego.',
    displayGroup: 'Pantalla',
    highContrast: 'Sombras de alto contraste',
    crt: 'Filtro CRT',
    on: 'Activado',
    off: 'Desactivado',
    percent: '{value}%',
  },
  levelSelect: {
    profilesLabel: 'Partidas guardadas',
    emptyState: 'No hay partidas guardadas. Elige Jugar en la pantalla de título para empezar tu ascenso.',
    play: 'Jugar',
    playAria: 'Jugar {name}',
    progress: 'Niveles completados',
    progressCount: '{done} / {total}',
    title: 'El ascenso',
    subtitle: 'Elige dónde despertar durante el ascenso',
    back: 'Volver',
    stageNumber: 'Nivel {number}',
    states: { locked: 'Bloqueado', open: 'Sin completar', cleared: 'Completado' },
    lockedHint: 'Completa el nivel inferior para abrir este camino.',
    mapLabel: 'Mapa del castillo. Usa las flechas para subir, Enter para empezar y Escape para volver.',
  },
  noWebGL:
    'No se pudo iniciar la renderización 3D. Comprueba que la aceleración por hardware esté activada en tu navegador.',
  levelLoadFailed: 'No se pudo cargar este nivel. Recarga la página.',
  contextLost: 'La renderización dejó de responder y no se pudo restaurar. Recarga la página.',
  fatalGeneric: 'Algo salió mal. Recarga la página.',
  graphicsRestoring: 'La renderización se interrumpió. Restaurando…',
  reload: 'Recargar',
  victory: { heading: 'Nivel completado', continue: 'Continuar', continueHint: 'Enter', announce: 'Nivel completado' },
  story: {
    next: 'Siguiente',
    previous: 'Página anterior',
    reveal: 'Mostrar subtítulo completo',
    finish: 'Seguir subiendo',
    back: 'Volver al título',
    pageLabel: 'Página {page} de {total}',
    opening: {
      finish: 'Salir de la cueva',
      page1: {
        text: 'Hasta donde la sombrita podía recordar, su hogar era aquella cueva. Era oscura, fresca y estaba llena de pequeñas piedrecitas de formas excepcionales para no hacer absolutamente nada.',
        image: 'Una cueva oscura y acogedora donde la pequeña sombra y su familia descansan sobre piedras lisas.',
      },
      page2: {
        text: 'En una de las paredes, había un dibujo antiguo que mostraba a una sombra de la mano de un pequeño sol. La leyenda decía que una sombra abrazada por el sol ya no tendría que huir de la luz.',
        image: 'Un antiguo dibujo en la cueva de una sombra y un pequeño sol de la mano, medio oculto bajo el musgo.',
      },
      page3: {
        text: 'Mientras observaba la pared, vio un haz de luz que se expandía al fondo de la cueva y, al quitar algunas piedras, se encontró con un cielo enorme, una escalera de islas flotantes y un castillo demasiado grande. Definitivamente no era una idea común.',
        image:
          'Desde la boca oscura de la cueva, la sombra se asoma a unas islas flotantes que suben hacia un castillo altísimo.',
      },
      page4: {
        text: 'Al observar la cima, notó un brillo inusual. Parecía que llamaba a la pequeña sombra para que fuera a investigar por su cuenta.',
        image:
          'Un sol diminuto saluda con entusiasmo desde el parapeto más alto del castillo, casi cayéndose, mientras la sombra le devuelve el saludo.',
      },
      page5: {
        text: 'Decidida a aventurarse y confirmar si la leyenda era verdadera, partió hacia el castillo, con la esperanza de no tener que esconderse más y conocer a su nuevo amigo.',
        image:
          'La pequeña sombra da un paso hacia un camino sombreado que sale de la cueva, mirando el castillo lejano.',
      },
    },
    chapterOne: {
      page1: {
        text: 'La cueva quedó atrás, y cuanto más camina la sombrita, más camino parece quedar por delante en este castillo anticuado.',
        image: 'La pequeña sombra descansa en un rellano bajo una torre aún más alta.',
      },
      page2: {
        text: 'Tras descansar en una habitación que vio frente a ella, al salir por la puerta, se encontró con un entorno nuevo. Ahora, la luz de la luna estaba bajo control y el entorno había cambiado.',
        image: 'La sombra se esconde tras la mampostería mientras la luz de la luna llega al suelo.',
      },
      page3: {
        text: 'Los bancos que utilizaba para sentarse ahora estaban bloqueados por faroles y otras fuentes de luz.',
        image: 'Un farol cálido ilumina el lugar exacto que la sombra había elegido para descansar.',
      },
      page4: {
        text: 'El camino sigue dependiendo del cielo, pero ahora con obstáculos artificiales de luz a lo largo del recorrido.',
        image: 'La sombra estudia un camino resguardado alrededor de un farol encendido.',
      },
      page5: {
        text: 'Nuestra sombra aún no se había rendido. Sabía que la mayor recompensa estaba por llegar.',
        image: 'La sombra saluda con un pequeño gesto decidido hacia la siguiente parte del castillo.',
      },
    },
    ending: {
      finish: 'Caminar al sol',
      page1: {
        text: '¡Por fin llegaste a la cima, y la leyenda era real! El sol te espera para formar un gran dúo.',
        image:
          'La pequeña sombra alcanza al sol amigo, encantado, en la cima, con el alto castillo alzándose detrás de ellos.',
      },
      page2: {
        text: 'Un toque del sol y la sombra ya es capaz de caminar sobre cualquier superficie iluminada.',
        image: 'La sombra prueba la luz del sol con un pie y luego pasea con una calma exagerada.',
      },
      page3: {
        text: 'No fuiste el único ganador. Al fin y al cabo, el sol también encontró a otro amigo tras años y años solo.',
        image: 'Un eco sencillo del dibujo de la cueva, ahora con los dos nuevos amigos juntos.',
      },
      page4: {
        text: 'Su próximo paseo ya no necesita techos. ¿Cuál será el próximo destino de estos dos nuevos amigos?',
        image:
          'La pareja mira un pequeño camino soleado mientras un refugio portátil queda olvidado cerca, por si acaso.',
      },
    },
  },
  transition: { stageNumber: 'Nivel {n}' },
  clock: { label: 'Reloj del sol y la luna', window: 'Horario permitido: de {from} a {to}' },
  hints: {
    available: 'Pista disponible',
    availableAria: 'Pista disponible. Abre Pista para leerla.',
    openHint: 'Abrir pista',
    title: 'Pista',
    intro: '¿Necesitas un poco de ayuda con este nivel?',
    levelLabel: { vague: 'Una pequeña orientación', direct: 'Una pista más clara' },
    revealFirst: 'Mostrar una pista',
    revealDirect: 'Mostrar una pista más clara',
    allShown: 'Estas son todas las pistas de este nivel.',
    none: 'Este nivel no tiene pistas.',
    back: 'Volver',
  },
  rewindCard: {
    label: 'Lección sobre el tiempo',
    mark: '↺',
    title: 'Haz retroceder el día',
    text: '¿Perdiste la puerta? Mantén {timeRewind} para retroceder el tiempo.',
    toggleText: '¿Perdiste la puerta? Pulsa {timeRewind} para retroceder el tiempo. Vuelve a pulsar para parar.',
  },
  save: {
    memoryOnly: 'El progreso no se guardará en este navegador.',
    newerVersion: 'Esta partida guardada pertenece a una versión más reciente del juego. El progreso no se guardará.',
    corruptReset: 'No se pudieron leer los datos guardados y se restablecieron.',
    recoveredBackup: 'Los datos guardados se restauraron desde una copia de seguridad.',
  },
  ending: {
    reunionCard: 'Ahora el sol es tu amigo.',
    skipHint: 'Pulsa {key} para saltar',
    reunionLive: 'El pequeño sol baja para encontrarse contigo.',
    departureLive: 'La sombra y el sol saltan juntos de la torre. A continuación, los créditos.',
  },
  stages: {
    'leaving-the-cave': {
      name: 'Saliendo de la cueva',
      chapter: 'CAPÍTULO I · LA CUEVA',
      area: 'Quédate en la oscuridad. La luz del sol de afuera es peligrosa.',
      canvas:
        'Una cueva acogedora se abre a un claro del bosque. Sal por la boca de la cueva y sigue la sombra continua de los árboles y arbustos hasta el sendero del bosque. Usa WASD o las flechas para moverte. La cámara es fija.',
      hints: [
        'El suelo oscuro es seguro. El suelo claro, no.',
        'Sal por la boca de la cueva y quédate en las sombras de los árboles y arbustos hasta llegar al sendero del bosque.',
      ],
    },
    'crossing-the-forest': {
      name: 'Cruzando el bosque',
      chapter: 'CAPÍTULO I · EL BOSQUE',
      area: 'El sol bloquea el camino. Mira hasta dónde llegan las sombras.',
      canvas:
        'Un pequeño refugio de roca da a un claro soleado del bosque. Quédate bajo la roca y adelanta el tiempo hasta que las sombras de los árboles y arbustos se conecten por el claro, y luego camina hasta el sendero del bosque. Usa WASD o las flechas para moverte y mantén Shift izquierdo para adelantar el tiempo. La cámara es fija.',
      hints: [
        'Las sombras de los árboles pueden llegar más lejos a medida que el sol se mueve.',
        'Quédate bajo la roca, mantén {timeAdvance} hasta que un camino oscuro alcance el otro lado, luego suelta y cruza.',
      ],
    },
    'reaching-the-castle': {
      name: 'Llegando al castillo',
      chapter: 'CAPÍTULO I · LA PUERTA DEL CASTILLO',
      area: 'La hora correcta depende de dónde estés.',
      canvas:
        'El borde del bosque lleva a un refugio de descanso y a una puerta en arco del castillo. Adelanta el tiempo para llegar al refugio y, allí dentro, retrocede el tiempo para abrir el camino sombreado hasta la puerta. Usa WASD o las flechas para moverte, mantén Shift izquierdo para adelantar el tiempo y Shift derecho para retrocederlo. La cámara es fija.',
      hints: [
        'Una sombra que ayuda aquí puede no ayudar allá.',
        'Mantén {timeAdvance} hasta que la sombra alcance el refugio del medio y entra. Quédate allí, mantén {timeRewind} hasta una hora anterior y sigue la nueva sombra hasta la puerta.',
      ],
    },
    'service-courtyard': {
      name: 'El patio de servicio',
      chapter: 'CAPÍTULO I · EL CASTILLO',
      area: 'Llega primero a la puerta. Luego busca la hora en que se abre.',
      canvas:
        'Un patio de servicio del castillo con una torre alta, un hueco techado junto a un rastrillo cerrado y un pasaje cubierto detrás. Sigue la sombra de la torre hasta el hueco, adelanta el tiempo hasta que el rastrillo suba y cruza. Usa WASD o las flechas para moverte y mantén Shift izquierdo para adelantar el tiempo. La cámara es fija.',
      hints: [
        'Acércate a la puerta antes de buscar la hora en que se abre.',
        'Sigue la sombra de la torre hasta el hueco techado junto a la puerta. Quédate dentro, mantén {timeAdvance} hasta que suban las rejas, luego suelta y cruza.',
      ],
    },
    'two-gate-gallery': {
      name: 'La galería de las dos puertas',
      chapter: 'CAPÍTULO I · EL CASTILLO',
      area: 'Dos puertas. Dos horas distintas.',
      canvas:
        'Una galería de piedra techada en L, con dos rastrillos y una sala de guardia entre ellos. Adelanta el tiempo para pasar la primera puerta, detente en la sala de guardia y retrocede el tiempo para pasar la segunda. Usa WASD o las flechas para moverte, mantén Shift izquierdo para adelantar el tiempo y Shift derecho para retrocederlo. La cámara es fija.',
      hints: [
        'Por lo visto, los dos guardias siguen horarios distintos.',
        'Mantén {timeAdvance} hasta que se abra la primera puerta y entra en la sala de guardia. Quédate allí, mantén {timeRewind} hasta que se abra la segunda puerta y cruza.',
      ],
    },
    'awning-terrace': {
      name: 'La terraza de los toldos',
      chapter: 'CAPÍTULO I · EL CASTILLO',
      area: 'La tela lleva sombra adonde la piedra no llega.',
      canvas:
        'Una terraza pavimentada del castillo con tres refugios techados y dos toldos retráctiles en su fachada norte. Adelanta el tiempo hasta que el primer toldo dé sombra al camino hacia el refugio del medio y adelanta otra vez para el segundo toldo. Usa WASD o las flechas para moverte y mantén Shift izquierdo para adelantar el tiempo. La cámara es fija.',
      hints: [
        'La tela lleva sombra adonde la piedra no llega.',
        'Mantén {timeAdvance} hasta que la sombra del primer toldo alcance el refugio del medio y camina hasta allí. Quédate dentro y mantén {timeAdvance} otra vez hasta que el segundo toldo dé sombra al camino hacia la salida.',
      ],
    },
    'court-of-two-hours': {
      name: 'El patio de las dos horas',
      chapter: 'CAPÍTULO I · EL CASTILLO',
      area: 'Una puerta abierta aún necesita un camino con sombra.',
      canvas:
        'Un patio dividido del castillo con dos rastrillos, dos toldos y un alojamiento techado en la curva. Alinea la primera puerta con su toldo a una hora posterior, cruza hasta el alojamiento y retrocede el tiempo para alinear el segundo par. Usa WASD o las flechas para moverte, mantén Shift izquierdo para adelantar el tiempo y Shift derecho para retrocederlo. La cámara es fija.',
      hints: [
        'Una puerta abierta aún necesita un camino con sombra.',
        'Mantén {timeAdvance} hasta que el primer toldo y el muro bajo den sombra al camino por la puerta abierta y entra en el alojamiento. Quédate allí, mantén {timeRewind} hasta que el segundo toldo y la puerta se alineen y camina hasta la salida.',
      ],
    },
    'three-window-gallery': {
      name: 'La galería de las tres ventanas',
      chapter: 'CAPÍTULO I · EL CASTILLO',
      area: 'La hora segura cambia de una sala a otra.',
      canvas:
        'Una galería techada y sinuosa con tres ventanas con postigos y dos salas de descanso resguardadas. Adelanta el tiempo para la primera ventana, retrocédelo para la segunda y adelanta otra vez para la tercera. Usa WASD o las flechas para moverte, mantén Shift izquierdo para adelantar el tiempo y Shift derecho para retrocederlo. La cámara es fija.',
      hints: [
        'La hora segura cambia de una sala a otra.',
        'Mantén {timeAdvance} hasta que se cierre el primer postigo y camina hasta el primer descanso. Mantén {timeRewind} para el segundo postigo y sigue hasta el siguiente descanso. Luego mantén {timeAdvance} más allá de ambos para el tercero.',
      ],
    },
    'two-window-hall': {
      name: 'El salón de las dos ventanas',
      chapter: 'CAPÍTULO I · EL CASTILLO',
      area: 'Las ventanas pueden dejar entrar el peligro en una sala cómoda.',
      canvas:
        'Un salón cerrado de piedra con dos ventanas con postigos, un hueco resguardado y un rastrillo antes de la salida. Adelanta el tiempo hasta que se cierre el primer postigo, cruza hasta el hueco y adelanta hasta que se cierre el segundo postigo con la puerta abierta. Usa WASD o las flechas para moverte y mantén Shift izquierdo para adelantar el tiempo. La cámara es fija.',
      hints: [
        'Las ventanas pueden dejar entrar el peligro en una sala cómoda.',
        'Mantén {timeAdvance} hasta que se cierre el primer postigo y camina hasta el hueco. Quédate allí y mantén {timeAdvance} hasta que el segundo postigo esté cerrado y la puerta siga abierta.',
      ],
    },
    'clockwork-keep': {
      name: 'La torre del reloj',
      chapter: 'CAPÍTULO I · LA TORRE',
      area: 'Cada sala guarda su propia hora.',
      canvas:
        'Una larga torre del castillo con cuatro sectores de puertas, toldos y ventanas con postigos, unidos por tres descansos resguardados. La cámara sigue a la criatura. Adelanta el tiempo para el patio exterior, retrocédelo para la sala de guardia, adelanta otra vez para la logia y retrocede de nuevo para la sala interior. Usa WASD o las flechas para moverte, mantén Shift izquierdo para adelantar el tiempo y Shift derecho para retrocederlo.',
      hints: [
        'Cada sala guarda su propia hora. Planea desde el refugio antes de salir.',
        'Mantén {timeAdvance} para el patio exterior y luego {timeRewind} para la sala de guardia. En el alojamiento, mantén {timeAdvance} para la logia y, en la última alcoba, mantén {timeRewind} para la sala interior.',
      ],
    },
    'moonlit-terrace': {
      name: 'La terraza a la luz de la luna',
      chapter: 'CAPÍTULO II · LA TERRAZA',
      area: 'Las torres de vigía protegen los pasillos de la luz de la luna.',
      canvas:
        'Una larga terraza del castillo con tres sectores sobre el vacío, unidos por un pórtico techado, dos rellanos techados y un pórtico de salida, con una torre de vigía sobre cada pasillo abierto. La cámara sigue a la criatura. La luna es tan mortal como el sol. Adelanta el tiempo más allá del atardecer hasta que las sombras de luna de las torres cubran los pasillos y luego recorre los tres con el tiempo detenido. Usa WASD o las flechas para moverte, mantén Shift izquierdo para adelantar el tiempo y Shift derecho para retrocederlo.',
      hints: [
        'Después del atardecer sale la luna, y también quema. Observa dónde caen las sombras de las torres de vigía.',
        'Desde el pórtico, mantén {timeAdvance} un poco más allá del atardecer hasta que la sombra de la torre cubra todo el pasillo. Luego suelta y sigue los tres pasillos sombreados por los dos rellanos. El suelo oscuro junto a las sombras no es seguro; si te pasas, mantén {timeRewind} dentro de un rellano.',
      ],
    },
    'court-of-sun-and-moon': {
      name: 'La corte del sol y la luna',
      chapter: 'CAPÍTULO II · LA CORTE',
      area: 'Cada torre protege su corte a su propia hora.',
      canvas:
        'Una corte del castillo con tres sectores sobre el vacío, unidos por un pórtico techado, dos nichos techados y un pórtico de salida, con una torre junto a cada cruce abierto. La cámara sigue a la criatura. La luna es tan mortal como el sol. Cada cruce queda a la sombra de su propia torre a una hora distinta: el primero con el sol de la tarde avanzada, el segundo con la luna después del atardecer y el tercero con un sol de primera hora de la tarde. Usa WASD o las flechas para moverte, mantén Shift izquierdo para adelantar el tiempo y Shift derecho para retrocederlo.',
      hints: [
        'Una hora segura para una corte puede ser la hora equivocada para la siguiente. Observa la sombra de cada torre desde el refugio donde estás.',
        'Desde el pórtico, mantén {timeAdvance} hasta que el sol de la tarde avanzada tienda la sombra de la primera torre sobre el pasillo. En el primer nicho, mantén {timeAdvance} más allá del atardecer hasta que la sombra de la luna cubra el segundo pasillo. En el segundo nicho, mantén {timeRewind} hasta volver a la primera hora de la tarde, cuando la sombra del torreón alcance la salida.',
      ],
    },
    'lamplit-court': {
      name: 'La corte del farol',
      chapter: 'CAPÍTULO II · LA CORTE',
      area: 'Un farol mantiene iluminada la salida hasta que lo apagas.',
      canvas:
        'Una ruta de servicio del castillo con tres sectores sobre el vacío, unidos por un pórtico techado, dos rellanos techados, un nicho techado del interruptor y un pórtico de salida, con torres junto a cada cruce abierto. La cámara sigue a la criatura. La luna es tan mortal como el sol, y también el farol encendido junto al nicho. Un pilar alto protege el nicho del farol. Apaga el farol desde el nicho y espera a que las sombras de la luna de las últimas torres alcancen la salida. Usa WASD o las flechas para moverte, mantén Shift izquierdo para adelantar el tiempo, Shift derecho para retrocederlo y usa la acción de interactuar cerca del farol para accionarlo.',
      hints: [
        'El pilar junto al farol proyecta una sombra que el farol no alcanza. Quédate en ella para llegar al farol con seguridad.',
        'Desde el pórtico, mantén {timeAdvance} hasta que las sombras de la luna de las primeras torres alcancen el nicho. Detrás del pilar, suelta el tiempo y pulsa {interact} para apagar el farol. Luego mantén {timeAdvance} hasta que las últimas torres den sombra a los pasillos hasta la salida.',
      ],
    },
    'moonlit-awning-walk': {
      name: 'El paseo del toldo a la luz de la luna',
      chapter: 'CAPÍTULO II · LA CORTE',
      area: 'Dos toldos se abren a sus propias horas: uno de día, otro a la luz de la luna.',
      canvas:
        'Un paseo de servicio del castillo con cuatro sectores sobre el vacío, unidos por un pórtico techado, un refugio techado de la terraza, un alojamiento de servicio techado, un refugio de vigía techado y una salida cubierta. Dos toldos a rayas cuelgan de fachadas a lo largo de los patios abiertos, y dos torres altas vigilan la terraza y el patio de vigía. La cámara sigue a la criatura. La luna es tan mortal como el sol. Cruza el patio de suministros bajo la sombra del primer toldo de día, la terraza de la luna en la sombra de la torre de la terraza más tarde por la noche, el pasaje de servicio bajo la sombra de la luna del segundo toldo a una hora anterior de la noche y, por último, el patio de vigía en la sombra de la torre de vigía. Usa WASD o las flechas para moverte, mantén Shift izquierdo para adelantar el tiempo y Shift derecho para retrocederlo.',
      hints: [
        'El segundo toldo solo se abre al comienzo de la noche, y esa hora ya pasó cuando cruzas la terraza de la luna. Puedes retroceder el tiempo dentro del alojamiento de servicio.',
        'En el pórtico, mantén {timeAdvance} hasta que el primer toldo dé sombra al patio de suministros. En el refugio de la terraza, mantén {timeAdvance} pasada la puesta de sol hasta que la sombra de la torre alcance el alojamiento. En el alojamiento, mantén {timeRewind} hasta una hora anterior de la noche, cuando el segundo toldo da sombra al pasaje de servicio. En el refugio de vigía, mantén {timeAdvance} hasta que la torre de vigía dé sombra al camino hasta la salida.',
      ],
    },
    'night-market-gates': {
      name: 'Las puertas del mercado nocturno',
      chapter: 'CAPÍTULO II · LA CORTE',
      area: 'Dos toldos y dos puertas se abren a sus propias horas de la noche.',
      canvas:
        'Un mercado nocturno del castillo con cuatro sectores sobre el vacío, unidos por un pórtico techado, una casa de guardia techada, un refugio de servicio techado, un alojamiento de la puerta techado y una salida cubierta. Dos toldos a rayas cuelgan de fachadas a lo largo de los patios del mercado, un rastrillo cierra cada casa de puerta, y dos torres altas vigilan el patio junto a la muralla y el paso de la muralla hasta la salida. La cámara sigue a la criatura. La luna es tan mortal como el sol. Cruza el patio del mercado bajo la sombra de la luna del primer toldo mientras la puerta del mercado está abierta, el patio junto a la muralla en la sombra de la torre de la muralla a una hora anterior de la noche, el patio interior del mercado bajo la sombra de la luna del segundo toldo mientras la puerta interior está abierta, tarde por la noche, y el paso de la muralla en la sombra de la torre de la salida a una hora intermedia. Usa WASD o las flechas para moverte, mantén Shift izquierdo para adelantar el tiempo y Shift derecho para retrocederlo.',
      hints: [
        'Una puerta abierta no basta: su patio también debe estar a la sombra. Cada toldo da sombra a su patio solo mientras su puerta está abierta, y las sombras de las torres llegan a horas anteriores. Cambia el tiempo solo dentro de los refugios techados.',
        'En el pórtico, mantén {timeAdvance} hasta tarde por la noche, cuando el toldo del mercado da sombra al patio y la puerta del mercado está abierta. En la casa de guardia, mantén {timeRewind} hasta una hora anterior de la noche, cuando la torre de la muralla da sombra al patio junto a la muralla. En el refugio de servicio, mantén {timeAdvance} hasta más tarde que antes, cuando el toldo interior da sombra al patio interior y la puerta interior está abierta. En el alojamiento de la puerta, mantén {timeRewind} hasta una hora intermedia, cuando la torre de la salida da sombra al camino hasta la salida.',
      ],
    },
    'hall-of-sun-and-moon': {
      name: 'El salón del sol y la luna',
      chapter: 'CAPÍTULO II · LA CORTE',
      area: 'Dos ventanas miran a la luz del ocaso; sus contraventanas se cierran a sus propias horas.',
      canvas:
        'Un interior del castillo con tres sectores sobre el vacío: un vestíbulo techado, una larga galería solar con una ventana al oeste, un alojamiento techado, una larga galería nocturna con otra ventana al oeste, un refugio de vigía techado y profundo, un patio de vigía abierto junto a una torre alta y una salida cubierta. Un rastrillo cierra la puerta del fondo de cada galería. La cámara sigue a la criatura. La luna es tan mortal como el sol, y los dos brillan por las ventanas. Cruza la galería solar mientras su contraventana está cerrada y su puerta está abierta por la tarde, cruza la galería nocturna mientras su contraventana está cerrada y su puerta está abierta después del ocaso, y luego cruza el patio de vigía en la sombra de la luna de la torre, más tarde por la noche. Usa WASD o las flechas para moverte, mantén Shift izquierdo para adelantar el tiempo y Shift derecho para retrocederlo.',
      hints: [
        'Las ventanas nunca se oscurecen solas: después del ocaso, la luna también brilla por ellas. Cada galería solo es segura mientras su contraventana está cerrada, y su puerta tiene que estar abierta al mismo tiempo.',
        'En el vestíbulo, mantén {timeAdvance} hasta que la contraventana de la galería solar se cierre y su puerta se abra, y luego crúzala. En el alojamiento, mantén {timeAdvance} más allá del ocaso hasta que la contraventana de la galería nocturna se cierre y su puerta se abra, y luego crúzala. En el refugio de vigía, mantén {timeAdvance} un poco más, hasta que la sombra de la luna de la torre de vigía cruce el patio hasta la salida.',
      ],
    },
    'upper-service-rooms': {
      name: 'Las salas de servicio superiores',
      chapter: 'CAPÍTULO II · LA CORTE',
      area: 'Dos molinos, una sábana y una contraventana dan sombra cada uno a su hora.',
      canvas:
        'Una ruta del castillo con cuatro sectores sobre el vacío: un porche techado junto a un rellano bajo un alto molino de poste, un alojamiento techado, una terraza de ropa blanca bajo una sábana que se despliega desde la casa de la ropa, una sala del interruptor con un pilar alto junto a un farol encendido, una galería de servicio con una ventana y una abertura con contraventana, un rastrillo, una sala de vigía techada, un patio junto a un segundo molino y una salida cubierta. La cámara sigue a la criatura. La luna es tan mortal como el sol, y el farol encendido también. Adelanta el tiempo hasta que un par tendido de aspas del primer molino dé sombra al rellano, hasta que la sábana dé sombra a la terraza y, después del ocaso, hasta que la contraventana se cierre y la puerta se abra; apaga el farol detrás del pilar y luego adelanta hasta que un par de aspas quede tendido y dé sombra al patio. Usa WASD o las flechas para moverte, mantén Shift izquierdo para adelantar el tiempo, mantén Shift derecho para retrocederlo y usa la acción de interactuar cerca del farol para encenderlo o apagarlo.',
      hints: [
        'Las sombras de las aspas de los dos molinos solo se mueven mientras el tiempo se mueve. Cuando detienes el reloj, se detienen con él.',
        'Mantén {timeAdvance} en el porche hasta que un par tendido de aspas dé sombra al rellano, en el alojamiento hasta que la sábana dé sombra a la terraza y, en la sala del interruptor, más allá del ocaso hasta que la contraventana se cierre y la puerta se abra. Suelta el tiempo detrás del pilar y pulsa {interact} para apagar el farol; luego, en la sala de vigía, mantén {timeAdvance} hasta que un par de aspas tendido dé sombra al patio.',
      ],
    },
    'royal-service-suite': {
      name: 'La suite de servicio real',
      chapter: 'CAPÍTULO II · LA CORTE',
      area: 'Sábanas, contraventanas, puertas y dos molinos deben alinearse, y una luz puede volver a encenderse sin peligro.',
      canvas:
        'Una ruta del castillo con cuatro sectores sobre el vacío: un porche techado, una terraza de suministros bajo una sábana que se despliega desde la casa de suministros, una galería solar con una ventana de contraventana y un rastrillo, una sala del interruptor con un pilar alto junto a un farol encendido, un rellano bajo un molino de poste gigante, un alojamiento de ropa techado, una terraza de ropa bajo una segunda sábana, una galería lunar con una ventana de contraventana y un segundo rastrillo, una sala de vigía techada, un patio junto a un segundo molino y una salida cubierta. La cámara sigue a la criatura. La luna es tan mortal como el sol, y el farol encendido también. Adelanta el tiempo hasta que la sábana, la contraventana cerrada y la puerta abierta se alineen; adelanta más allá del ocaso hasta que la sombra lunar de un par tendido de aspas del molino gigante se extienda por el rellano y apaga el farol detrás del pilar; en el alojamiento, retrocede el tiempo hasta que la segunda sábana, la contraventana y la puerta se alineen, dejando que el farol se vuelva a encender detrás de ti; luego adelanta hasta que un par de aspas quede tendido sobre el patio. Usa WASD o las flechas para moverte, mantén Shift izquierdo para adelantar el tiempo, mantén Shift derecho para retrocederlo y usa la acción de interactuar cerca del farol para encenderlo o apagarlo.',
      hints: [
        'Una luz que apagaste vuelve a encenderse si retrocedes el tiempo a antes de apagarla. Cuando esa luz ya quedó muy atrás, dejar que se encienda de nuevo no hace daño.',
        'Mantén {timeAdvance} en el porche hasta que la sábana dé sombra a la terraza, la contraventana se cierre y la puerta se abra. En la sala del interruptor, mantén {timeAdvance} más allá del ocaso hasta que la sombra lunar de un par tendido de aspas del molino gigante se extienda por el rellano; suelta el tiempo detrás del pilar y pulsa {interact}. En el alojamiento de ropa, mantén {timeRewind} hasta que la segunda sábana, la contraventana y la puerta se alineen de nuevo; el farol se vuelve a encender detrás de ti. En la sala de vigía, mantén {timeAdvance} hasta que un par de aspas tendido dé sombra al patio.',
      ],
    },
    'royal-observatory': {
      name: 'El observatorio real',
      chapter: 'CAPÍTULO II · LA CORTE',
      area: 'Dos faroles, dos sábanas, dos contraventanas, dos puertas, dos molinos y el alba: retrocede el tiempo solo hasta donde lo permitan las luces que deben seguir apagadas.',
      canvas:
        'Una ruta del castillo con cinco sectores sobre el vacío, de la noche al alba: un porche techado, un rellano bajo un molino alto, una cámara alta con una ventana de contraventana y un rastrillo, una sala del interruptor con un pilar alto junto a un farol encendido, una logia de secado bajo una sábana que se despliega desde la casa de secado, un alojamiento de secado techado, un paso junto a un segundo molino, una galería alta del molino con una ventana de contraventana y un segundo rastrillo, una segunda sala del interruptor con su propio pilar y farol encendido, un adarve bajo una segunda sábana, un alojamiento del alba techado, un patio solar junto a un torreón bajo y una salida cubierta. La cámara sigue a la criatura. La luna es tan mortal como el sol, y los faroles encendidos también. Adelanta el tiempo hasta que la sombra lunar de las aspas del primer molino, la contraventana cerrada y la puerta abierta se alineen; retrocede hasta que la sábana de secado se despliegue y apaga el primer farol detrás de su pilar; adelanta hasta que un par de aspas tendido, la segunda contraventana cerrada y la segunda puerta abierta se alineen; retrocede hasta que la sábana del adarve se despliegue, todavía después de haber apagado el primer farol, y apaga el segundo farol detrás de su pilar; luego adelanta más allá del amanecer hasta que la larga sombra del torreón cruce el patio. Usa WASD o las flechas para moverte, mantén Shift izquierdo para adelantar el tiempo, mantén Shift derecho para retrocederlo y usa la acción de interactuar cerca de un farol para encenderlo o apagarlo.',
      hints: [
        'Una luz que apagaste vuelve a encenderse si retrocedes el tiempo a antes de apagarla. Elige primero la hora que necesita el cruce y solo entonces apaga su luz.',
        'Mantén {timeAdvance} en el porche hasta que la sombra lunar de las aspas del primer molino se extienda por el rellano, la contraventana se cierre y la puerta se abra. En la primera sala del interruptor, mantén {timeRewind} hasta que la sábana de secado se despliegue; suelta el tiempo detrás del pilar y pulsa {interact}. En el alojamiento de secado, mantén {timeAdvance} hasta que un par de aspas tendido dé sombra al paso y la segunda contraventana y la segunda puerta se alineen. En la segunda sala del interruptor, mantén {timeRewind} hasta que la sábana del adarve se despliegue; esa hora sigue siendo posterior a cuando apagaste el primer farol, así que sigue apagado. Suelta el tiempo detrás del pilar y pulsa {interact}. En el alojamiento del alba, mantén {timeAdvance} más allá del amanecer hasta que la larga sombra del torreón cruce el patio.',
      ],
    },
    'crown-keep': {
      name: 'La fortaleza de la corona',
      chapter: 'CAPÍTULO II · LA CUMBRE',
      area: 'Todas las luces y todos los mecanismos del castillo, entre el final de la noche y la mañana: apaga cada farol y luego retrocede el tiempo detrás de él.',
      canvas:
        'La cumbre del castillo en seis sectores sobre el vacío, del final de la noche a la mañana: un porche techado, un rellano bajo un molino alto, una cámara a la luz de la luna con una ventana de contraventana y un rastrillo, una sala del interruptor con un pilar alto junto a un farol encendido, una terraza de secado bajo una sábana que se despliega desde la casa de secado, un alojamiento de secado techado, un patio junto a un segundo molino, una galería a la luz de la luna con una ventana de contraventana y un segundo rastrillo, una segunda sala del interruptor con su propio pilar y farol encendido, un adarve bajo una segunda sábana, un alojamiento del alba techado, una almena hacia el torreón de la luna, un largo pórtico techado de la cumbre, un patio del amanecer junto al torreón del sol y un patio cubierto del encuentro. La cámara sigue a la criatura. La luna es tan mortal como el sol, y los faroles encendidos también. Adelanta el tiempo hasta que la sombra lunar de las aspas del primer molino, la contraventana cerrada y la puerta abierta se alineen; adelanta más allá del amanecer hasta que la sábana de secado se despliegue y apaga el primer farol detrás de su pilar; en el alojamiento de secado, retrocede hasta la noche hasta que un par de aspas tendido, la segunda contraventana cerrada y la segunda puerta abierta se alineen; adelanta más allá del amanecer hasta que la sábana del adarve se despliegue y apaga el segundo farol detrás de su pilar; en el alojamiento del alba, retrocede hasta la noche hasta que la larga sombra del torreón de la luna se extienda por la almena; luego adelanta más allá del amanecer hasta que la sombra del torreón del sol cruce el patio. Usa WASD o las flechas para moverte, mantén Shift izquierdo para adelantar el tiempo, mantén Shift derecho para retrocederlo y usa la acción de interactuar cerca de un farol para encenderlo o apagarlo.',
      hints: [
        'Un farol que apagaste vuelve a encenderse si retrocedes el tiempo a antes de apagarlo, así que déjalo bien atrás primero. Desde un refugio fuera de su luz, retroceder a antes del interruptor es seguro.',
        'Mantén {timeAdvance} en el porche hasta que la sombra lunar de las aspas del primer molino se extienda por el rellano, la contraventana se cierre y la puerta se abra. En la primera sala del interruptor, mantén {timeAdvance} más allá del amanecer hasta que la sábana de secado se despliegue; suelta el tiempo detrás del pilar y pulsa {interact}. En el alojamiento de secado, mantén {timeRewind} hasta la noche hasta que un par de aspas tendido dé sombra al patio del molino y la segunda contraventana y la segunda puerta se alineen. En la segunda sala del interruptor, mantén {timeAdvance} más allá del amanecer hasta que la sábana del adarve se despliegue; suelta el tiempo detrás del pilar y pulsa {interact}. En el alojamiento del alba, mantén {timeRewind} hasta que la larga sombra del torreón de la luna se extienda por la almena. En el pórtico de la cumbre, mantén {timeAdvance} más allá del amanecer hasta que la sombra del torreón del sol cruce el patio.',
      ],
    },
  },
};
