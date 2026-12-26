document.addEventListener('DOMContentLoaded', () => {
    
    const boardElement = document.getElementById('puzzle-board');
    const workspaceElement = document.getElementById('game-workspace');
    const scatteredLayer = document.getElementById('scattered-layer');
    const gameInstruction = document.getElementById('game-instruction');
    const mascotText = document.getElementById('mascot-text');
    const moveCountDisplay = document.getElementById('move-count');
    const timerDisplay = document.getElementById('timer');
    const btnMenuToggle = document.getElementById('btn-menu-toggle');
    const btnMenuClose = document.getElementById('btn-menu-close');
    const sideMenuOverlay = document.getElementById('side-menu-overlay');
    const btnPause = document.getElementById('btn-pause');
    const btnBackMenu = document.getElementById('btn-back-menu');
    const btnCancelGame = document.getElementById('btn-cancel-game');
    const btnHelp = document.getElementById('btn-help');
    const victoryModal = document.getElementById('victory-modal');
    const finalTimeDisplay = document.getElementById('final-time');
    const finalMovesDisplay = document.getElementById('final-moves');
    const btnReplay = document.getElementById('btn-replay');
    const btnMenu = document.getElementById('btn-menu');

    let config = { size: 3, difficulty: 'easy', time: 'free', stimuli: 'visual' };
    // Imágenes de la galería (mismo orden que seleccion.html): las únicas que se pueden armar.
    // Todas son cuadradas (1080 × 1080) para que el tablero, la miniatura y la referencia no se deformen.
    // Si se agrega o quita una imagen, cambiar también seleccion.html y assets/images/CREDITOS.md.
    const GALLERY_IMAGES = [
        'assets/images/perro.jpg',
        'assets/images/gato.jpg',
        'assets/images/paisaje.jpg',
        'assets/images/numeros.jpg',
        'assets/images/colores.jpg',
        'assets/images/heroe.jpg'
    ];
    let imageSrc = '';
    let moves = 0;
    // Cronómetro: tiempo acumulado que solo avanza mientras el juego está en marcha.
    let elapsedMs = 0;
    let lastTick = null;      // null = cronómetro detenido
    let timeLimit = null;     // segundos; null = modo libre
    let extraSeconds = 0;     // tiempo sumado con "Más tiempo"
    let warningsGiven = 0;    // cuántos avisos de TIME_WARNINGS ya se dieron
    let slots = [];           // casillas del tablero en orden (fila por fila)
    let isPaused = false;
    const TIME_WARNINGS = [30, 10]; // segundos restantes en los que se avisa (modo cronometrado)
    let timerInterval;
    let hintsUsed = 0;
    let pointerState = null;
    let gameEnded = false;
    const DRAG_THRESHOLD = 10; // px que debe moverse el dedo para contar como arrastre y no como toque
    const MIN_PIECE_PX = 60;   // tamaño mínimo de cada pieza cuando el ancho lo permite (HU-NF03 CA3)
    // Un solo modo de interacción en todos los niveles (HU-F04/F05/F06):
    // arrastrar mueve; tocar selecciona; con una pieza seleccionada, tocar otra casilla la mueve;
    // el botón "Girar" (solo si la pieza está girada) la rota.
    let selectedPiece = null;
    const btnRotate = document.getElementById('btn-rotate');
    let totalPieces = 0;
    // Sugerencia de ayuda (HU-F10 CA3): si pasan 20 s sin colocar una pieza nueva, el asistente
    // sugiere "Ayúdame". Solo el progreso (más piezas correctas) reinicia la cuenta.
    const HELP_SUGGESTION_MS = 20000;
    let idleTimer;
    let placedRecord = 0;     // mayor número de piezas correctas alcanzado
    let hintTimeout;          // quita el resaltado de "Ayúdame"
    let boardWidth, boardHeight;
    // "Jugar de nuevo" y "Reintentar" recargan con ?repetir=1: es la misma partida otra vez,
    // así que el tutorial no se repite aunque el ajuste "Mostrar el tutorial al iniciar" esté activado.
    const REPLAY_URL = 'juego.html?repetir=1';
    let isReplay = false;

    initGame();

    // Lectura del almacenamiento local siempre protegida: si el navegador lo bloquea
    // (modo privado, permisos), el juego sigue con los valores por defecto.
    function storageGet(key) {
        try { return localStorage.getItem(key); } catch (err) { return null; }
    }

    function initGame() {
        try {
            const savedConfig = storageGet('puzzleConfig');
            if (savedConfig) config = { ...config, ...JSON.parse(savedConfig) };
        } catch (err) { /* configuración dañada: se juega con la de por defecto */ }

        // Solo se usa una imagen de la galería: el valor guardado va dentro de url('…'),
        // así que nunca se usa tal cual. Si falta o no está en la lista, la primera.
        const savedImage = storageGet('selectedPuzzleImage');
        imageSrc = GALLERY_IMAGES.includes(savedImage) ? savedImage : GALLERY_IMAGES[0];

        const params = new URLSearchParams(window.location.search);
        if (params.get('repetir') === '1') {
            isReplay = true;
            params.delete('repetir'); // recargar a mano (F5) vuelve a contar como partida nueva
            const query = params.toString();
            history.replaceState(null, '', window.location.pathname + (query ? `?${query}` : ''));
        }

        setupReferenceImage();

        requestAnimationFrame(() => {
            setupBoardDimensions();
            // Tutorial de práctica (HU-F01): arma su propio tablero de 2 × 2 y, al terminar,
            // el de la partida real. Si no toca mostrarlo, la partida empieza de inmediato.
            if (shouldShowTutorial()) {
                startPractice();
            } else {
                generatePuzzle();
                setupBoardDimensions(); // otra vez, ya con las casillas creadas (cuenta su borde)
                startGame();
            }
        });

        window.addEventListener('resize', () => {
            setupBoardDimensions();
            positionPractice(); // el tablero cambió de tamaño
        });
        // Al girar el dispositivo algunos navegadores miden tarde: se recalcula tras un instante.
        window.addEventListener('orientationchange', () => setTimeout(() => {
            setupBoardDimensions();
            positionPractice();
        }, 200));
    }

    // Arranque real de la partida: presenta el nivel y pone en marcha el tiempo.
    function startGame() {
        introduceLevel();
        startTimer();
        restartHelpTimer();
    }

    // Imagen de referencia (RF6): miniatura siempre visible y vista ampliada en un diálogo.
    function setupReferenceImage() {
        const thumb = document.getElementById('reference-thumb');
        const full = document.getElementById('reference-full');
        const btnReference = document.getElementById('btn-reference');
        const overlay = document.getElementById('reference-overlay');
        const btnClose = document.getElementById('btn-reference-close');
        if (!thumb || !full || !btnReference || !overlay || !btnClose) return;

        thumb.src = imageSrc;
        full.src = imageSrc;

        btnReference.addEventListener('click', openReference);
        btnClose.addEventListener('click', closeReference);
        // Tocar el fondo oscuro también cierra.
        overlay.addEventListener('click', (e) => { if (e.target === overlay) closeReference(); });

        trapModalKeys(overlay, closeReference);
    }

    // Patrón común de los modales: Escape ejecuta onEscape (si existe) y Tab no sale del diálogo.
    function trapModalKeys(overlay, onEscape) {
        overlay.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                e.stopPropagation();
                if (onEscape) onEscape();
            } else if (e.key === 'Tab') {
                const focusables = overlay.querySelectorAll('button, [href], [tabindex]:not([tabindex="-1"])');
                const first = focusables[0];
                const last = focusables[focusables.length - 1];
                if (!Array.from(focusables).includes(document.activeElement)) {
                    e.preventDefault();
                    first.focus();
                } else if (e.shiftKey && document.activeElement === first) {
                    e.preventDefault();
                    last.focus();
                } else if (!e.shiftKey && document.activeElement === last) {
                    e.preventDefault();
                    first.focus();
                }
            }
        });
    }

    // Mientras hay un diálogo abierto, el resto de la página queda inerte:
    // ni el teclado ni el lector de pantalla pueden salir del diálogo.
    function setPageInert(isInert) {
        document.querySelectorAll('body > .skip-link, body > header, body > main, body > aside')
            .forEach(el => { el.inert = isInert; });
    }

    function showOverlay(overlay, focusTarget) {
        setPageInert(true);
        overlay.classList.remove('hidden');
        overlay.setAttribute('aria-hidden', 'false');
        if (focusTarget) focusTarget.focus();
    }

    function hideOverlay(overlay) {
        overlay.classList.add('hidden');
        overlay.setAttribute('aria-hidden', 'true');
        setPageInert(false);
    }

    // Devuelve el foco al control que abrió la ventana; si ya no se ve (por ejemplo,
    // un botón del menú lateral cerrado), usa el control de respaldo.
    function focusBack(preferred, fallback) {
        // Se intenta el control original y se comprueba que de verdad recibió el foco
        // (un botón dentro del menú cerrado está oculto con visibility y no lo acepta).
        if (preferred && document.contains(preferred) && !preferred.closest('[inert]')) {
            preferred.focus();
            if (document.activeElement === preferred) return;
        }
        if (fallback) fallback.focus();
    }

    // --- Pausa: congela el cronómetro y muestra un modal accesible ---

    const pauseOverlay = document.getElementById('pause-overlay');
    const btnResume = document.getElementById('btn-resume');
    if (pauseOverlay && btnResume) {
        btnResume.addEventListener('click', resumeGame);
        trapModalKeys(pauseOverlay, resumeGame);
    }

    function pauseGame() {
        if (isPaused || gameEnded || !pauseOverlay) return;
        isPaused = true;
        stopTimer();
        clearTimeout(idleTimer);
        stopAssistantVoice();
        closeReference(false);
        if (!sideMenuOverlay.classList.contains('hidden')) closeSideMenu();
        showOverlay(pauseOverlay, btnResume);
        announceToScreenReader('Juego en pausa. El tiempo está detenido.');
    }

    function resumeGame() {
        if (!isPaused) return;
        isPaused = false;
        hideOverlay(pauseOverlay);
        if (btnMenuToggle) btnMenuToggle.focus();
        startTimer();
        restartHelpTimer(); // la pausa no cuenta como tiempo trabado
        announceToScreenReader('¡Seguimos jugando!');
    }

    // --- Tiempo agotado (modo cronometrado) ---

    // Opciones (HU-F12 CA3, HU-NF09 CA3, WCAG 2.2.1): "Más tiempo" (la opción segura,
    // también con Escape), "Reintentar" y "Volver" al menú.
    const EXTRA_TIME_SECONDS = 60;
    const timeoutOverlay = document.getElementById('timeout-overlay');
    const btnTimeoutMore = document.getElementById('btn-timeout-more');
    const btnTimeoutRetry = document.getElementById('btn-timeout-retry');
    const btnTimeoutMenu = document.getElementById('btn-timeout-menu');
    let timeUpActive = false;        // la ventana de tiempo agotado está abierta
    let focusBeforeTimeUp = null;    // dónde estaba el foco cuando se acabó el tiempo
    if (timeoutOverlay) trapModalKeys(timeoutOverlay, addMoreTime);
    if (btnTimeoutMore) btnTimeoutMore.addEventListener('click', addMoreTime);
    if (btnTimeoutRetry) btnTimeoutRetry.addEventListener('click', () => window.location.href = REPLAY_URL);
    if (btnTimeoutMenu) btnTimeoutMenu.addEventListener('click', () => window.location.href = 'index.html');

    // Suma 60 s y continúa la MISMA partida: las piezas no se tocan. Revierte todo lo que
    // handleTimeUp dejó "terminado" para que la victoria y los avisos vuelvan a funcionar.
    function addMoreTime() {
        if (!timeUpActive) return;
        timeUpActive = false;
        extraSeconds += EXTRA_TIME_SECONDS;
        gameEnded = false;
        warningsGiven = 0;               // el aviso de 30 s puede volver a salir
        const badge = timerDisplay ? timerDisplay.closest('.timer-badge') : null;
        if (badge) badge.classList.remove('timer-warning');
        hideTimeWarning();

        hideOverlay(timeoutOverlay);
        focusBack(focusBeforeTimeUp, btnMenuToggle);
        focusBeforeTimeUp = null;

        startTimer();                    // recalcula el límite con el tiempo extra y reinicia el intervalo
        restartHelpTimer();
        updateRotateButton();
        giveFeedback('¡Tienes un minuto más! Tú puedes.',
            `Tienes ${EXTRA_TIME_SECONDS} segundos más. Las piezas siguen donde las dejaste.`);
        checkCompletion();               // por si el tablero ya estaba completo
    }

    function handleTimeUp() {
        if (gameEnded) return;
        gameEnded = true;
        timeUpActive = true;
        focusBeforeTimeUp = document.activeElement;
        stopTimer();
        // El tiempo usado queda exactamente en el límite: "Más tiempo" suma 60 s justos.
        elapsedMs = timeLimit * 1000;
        renderTimer();
        clearTimeout(idleTimer);
        if (pointerState) endPointerInteraction();
        setSelection(null);
        clearHint();
        closeReference(false);
        if (!sideMenuOverlay.classList.contains('hidden')) closeSideMenu();

        const placed = document.querySelectorAll('.puzzle-piece.correct').length;
        const summary = `Colocaste ${placed} de ${totalPieces} piezas. ¡Buen trabajo!`;
        const summaryEl = document.getElementById('timeout-summary');
        if (summaryEl) summaryEl.textContent = summary;

        if (timeoutOverlay) showOverlay(timeoutOverlay, btnTimeoutMore);
        assistantSay('¡Se acabó el tiempo! ¿Quieres un minuto más?');
        announceToScreenReader(`Se acabó el tiempo. ${summary} Puedes pedir más tiempo, reintentar o volver al menú.`);
    }

    function isReferenceOpen() {
        const overlay = document.getElementById('reference-overlay');
        return !!overlay && !overlay.classList.contains('hidden');
    }

    function openReference() {
        const overlay = document.getElementById('reference-overlay');
        if (!overlay || gameEnded) return;
        showOverlay(overlay, document.getElementById('btn-reference-close'));
        window.Voz.decir('Así debe quedar.', {
            interrumpir: true,
            sr: 'Imagen de referencia abierta. Así debe quedar el rompecabezas. Presiona Escape para cerrar.'
        });
        practiceAfter('reference-open');
    }

    function closeReference(restoreFocus = true) {
        const overlay = document.getElementById('reference-overlay');
        if (!overlay || !isReferenceOpen()) return;
        hideOverlay(overlay);
        const btnReference = document.getElementById('btn-reference');
        if (restoreFocus && btnReference) btnReference.focus();
        practiceAfter('reference-close');
    }

    // Puntaje (RF9): 100 puntos por pieza, menos 2 por movimiento, 1 por segundo y 20 por cada "Ayúdame",
    // multiplicado según la dificultad. Nunca baja de 10 puntos por pieza.
    function calculateScore(seconds) {
        const multiplier = { easy: 1, medium: 1.5, hard: 2 }[config.difficulty] || 1;
        const base = totalPieces * 100 - moves * 2 - seconds - hintsUsed * 20;
        return Math.round(Math.max(totalPieces * 10, base) * multiplier);
    }

    function setupBoardDimensions() {
        const container = document.querySelector('.board-area');
        if (!container) return;

        // Se mide con el tablero plegado: así la tarjeta (que ahora puede crecer con su
        // contenido) no hereda el tamaño anterior al achicar la ventana.
        workspaceElement.style.width = '0px';
        workspaceElement.style.height = '0px';

        // Espacio libre real: alto de la tarjeta menos su relleno y lo que ocupan
        // la barra de instrucción y la fila de botones.
        const cs = getComputedStyle(container);
        let othersHeight = 0;
        for (const child of container.children) {
            if (child === workspaceElement) continue;
            const s = getComputedStyle(child);
            if (s.position === 'absolute' || s.display === 'none') continue;
            othersHeight += child.offsetHeight + parseFloat(s.marginTop) + parseFloat(s.marginBottom);
        }
        const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
        const availWidth = container.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        // En pantallas angostas la tarjeta no tiene alto fijo (crece con el contenido), así que
        // su alto no sirve de referencia: se usa lo que queda de la ventana debajo de la tarjeta.
        const cardTop = container.getBoundingClientRect().top;
        const availHeight = Math.max(
            container.clientHeight - padY - othersHeight - 10,
            window.innerHeight - cardTop - padY - othersHeight - 16);

        // Tamaño mínimo (HU-NF03 CA3): cada pieza mide al menos MIN_PIECE_PX. Para lograrlo el
        // tablero puede ser más alto que el espacio libre (la página baja con scroll vertical),
        // pero nunca más ancho que la tarjeta: en 360 px no aparece scroll horizontal.
        // Se descuentan el borde y el relleno del tablero, los huecos y el borde de cada casilla.
        const bs = getComputedStyle(boardElement);
        const slot = boardElement.querySelector('.drop-zone');
        const slotBorders = slot
            ? parseFloat(getComputedStyle(slot).borderLeftWidth) + parseFloat(getComputedStyle(slot).borderRightWidth)
            : 4; // antes de crear las casillas: su borde es de 2 px por lado
        const overhead = parseFloat(bs.borderLeftWidth) + parseFloat(bs.borderRightWidth) +
            parseFloat(bs.paddingLeft) + parseFloat(bs.paddingRight) +
            (parseFloat(bs.columnGap) || 0) * (config.size - 1) + slotBorders * config.size;
        const minForPieces = Math.ceil(MIN_PIECE_PX * config.size + overhead);

        let size = Math.min(availWidth, availHeight);
        size = Math.max(size, Math.min(minForPieces, availWidth), Math.min(280, availWidth));
        size = Math.floor(Math.min(size, 800));

        workspaceElement.style.width = `${size}px`;
        workspaceElement.style.height = `${size}px`;

        // Si al crecer el tablero aparece la barra de scroll vertical (la tarjeta pierde ancho) o
        // algún max-height lo recorta, dejaría de ser cuadrado: se ajusta al lado más corto real.
        const realRect = workspaceElement.getBoundingClientRect();
        const realSide = Math.floor(Math.min(realRect.width, realRect.height));
        if (realSide < size) {
            size = realSide;
            workspaceElement.style.width = `${size}px`;
            workspaceElement.style.height = `${size}px`;
        }
        
        boardWidth = size;
        boardHeight = size;

        boardElement.style.gridTemplateColumns = `repeat(${config.size}, 1fr)`;
        boardElement.style.gridTemplateRows = `repeat(${config.size}, 1fr)`;
        
        document.documentElement.style.setProperty('--board-width', `${size}px`);
        document.documentElement.style.setProperty('--board-height', `${size}px`);

        updateRotateButton(); // el tablero cambió de tamaño: el botón "Girar" sigue a su pieza
    }

    function generatePuzzle() {
        totalPieces = config.size * config.size;
        
        const pieceWPercent = 100 / (config.size - 1);
        const pieceHPercent = 100 / (config.size - 1);

        boardElement.innerHTML = '';
        scatteredLayer.innerHTML = '';
        setSelection(null);
        let piecesArray = [];
        const hasRotation = config.difficulty === 'hard'; // solo en Difícil empiezan piezas giradas

        gameInstruction.textContent = levelLabel();

        // Barra de instrucción sobre el tablero: la misma forma de jugar en todos los niveles.
        const boardInstruction = document.getElementById('board-instruction');
        if (boardInstruction) {
            // Una sola instrucción; girar se pide al tocar una pieza que está de lado.
            boardInstruction.textContent = 'Arrastra cada pieza a su lugar';
        }

        // Estructura de cuadrícula accesible: grid > row > gridcell. Las filas usan
        // display: contents, así que el diseño (CSS grid) no cambia.
        slots = [];
        for (let r = 0; r < config.size; r++) {
            const rowEl = document.createElement('div');
            rowEl.classList.add('board-row');
            rowEl.setAttribute('role', 'row');
            for (let c = 0; c < config.size; c++) {
                const slot = document.createElement('div');
                slot.classList.add('drop-zone');
                slot.setAttribute('role', 'gridcell');
                slot.dataset.index = slots.length;
                rowEl.appendChild(slot);
                slots.push(slot);
            }
            boardElement.appendChild(rowEl);
        }

        for (let i = 0; i < totalPieces; i++) {
            const row = Math.floor(i / config.size);
            const col = i % config.size;

            const piece = document.createElement('div');
            piece.classList.add('puzzle-piece');
            piece.id = `piece-${i}`;
            piece.dataset.correctIndex = i;
            
            piece.style.backgroundImage = `url('${imageSrc}')`;
            piece.style.backgroundPosition = `${col * pieceWPercent}% ${row * pieceHPercent}%`;
            piece.style.width = '100%';
            piece.style.height = '100%';

            // Fácil y Medio: orientación correcta. Difícil: giro aleatorio.
            const rot = hasRotation ? Math.floor(Math.random() * 4) * 90 : 0;
            piece.dataset.currentRotation = rot;  // 0/90/180/270: lo que se valida
            piece.dataset.visualRotation = rot;   // ángulo acumulado: el giro siempre anima +90°
            setPieceTransform(piece);

            enablePointerControls(piece);
            piece.setAttribute('tabindex', '-1');
            piece.setAttribute('role', 'button');
            piece.setAttribute('aria-pressed', 'false'); // true mientras está seleccionada
            piece.addEventListener('keydown', handlePieceKeydown);

            piecesArray.push(piece);
        }

        // Fácil: solo un tercio de las piezas cambia de lugar. Medio y Difícil: barajado completo.
        const order = config.difficulty === 'easy' ? partialShuffle(piecesArray) : fullShuffle(piecesArray);
        order.forEach((piece, index) => {
            slots[index].appendChild(piece);
            updatePieceAriaLabel(piece, index, parseInt(piece.dataset.currentRotation));
        });

        // Foco itinerante: el tablero es una sola parada de tabulación y dentro se navega con flechas.
        const firstPiece = slots[0] && slots[0].children[0];
        if (firstPiece) firstPiece.setAttribute('tabindex', '0');

        // Las piezas que ya empiezan bien colocadas quedan marcadas desde el inicio.
        document.querySelectorAll('.puzzle-piece').forEach(p => validatePiece(p, false));
        placedRecord = document.querySelectorAll('.puzzle-piece.correct').length;

        // Indicador visual (estático) de "arrastra o toca" en la primera pieza que falta colocar.
        const firstPending = document.querySelector('.puzzle-piece:not(.correct)');
        if (firstPending) addVisualCue(firstPending, 'both');
    }

    // Fisher–Yates: barajado uniforme. Se repite si el tablero queda ya resuelto.
    function fullShuffle(pieces) {
        const arr = pieces.slice();
        const isSolved = () => arr.every((p, idx) => parseInt(p.dataset.correctIndex) === idx);
        do {
            for (let i = arr.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [arr[i], arr[j]] = [arr[j], arr[i]];
            }
        } while (arr.length > 1 && isSolved());
        return arr;
    }

    // Desordena solo un tercio de las piezas (mínimo 2): cada una elegida pasa al lugar
    // de la siguiente, así ninguna de ellas queda por casualidad en su sitio.
    function partialShuffle(pieces) {
        const arr = pieces.slice();
        const k = Math.min(arr.length, Math.max(2, Math.round(arr.length / 3)));
        const indices = arr.map((_, idx) => idx);
        for (let i = indices.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [indices[i], indices[j]] = [indices[j], indices[i]];
        }
        const chosen = indices.slice(0, k);
        chosen.forEach((from, j) => { arr[chosen[(j + 1) % k]] = pieces[from]; });
        return arr;
    }

    function levelLabel() {
        return { easy: 'Nivel Fácil', medium: 'Nivel Medio', hard: 'Nivel Difícil' }[config.difficulty] || 'Nivel Fácil';
    }

    // Presentación del nivel al empezar la partida (después del tutorial, si lo hubo).
    function introduceLevel() {
        // Una sola instrucción por mensaje; lo de girar se dice al tocar una pieza girada.
        // En cola: si el tutorial acaba de felicitar, se dice después, sin cortarlo.
        window.Voz.decir('Arrastra cada pieza a su lugar.', { icon: 'move', sr: `${levelLabel()}. ${keyboardHelpText()}` });
    }

    // Ayuda de teclado para el lector de pantalla (la voz del asistente nunca la lee).
    function keyboardHelpText() {
        const rotateText = config.difficulty === 'hard' ? ' R o el botón Girar gira la pieza.' : '';
        return 'Usa las flechas para moverte por el tablero. Enter o Espacio selecciona una pieza; ' +
            `en otra casilla, la mueve allí.${rotateText} Escape cancela la selección.`;
    }

    function updatePieceAriaLabel(piece, slotIndex, rotation) {
        const pieceNumber = slotIndex + 1;
        const positionText = `Pieza ${pieceNumber}`;

        if (piece.classList.contains('correct')) {
            piece.setAttribute('aria-label', `${positionText}, colocada correctamente`);
            return;
        }

        let stateText = '';
        if (config.difficulty === 'hard') {
            stateText = rotation === 0 ? ', orientación correcta' : `, girada ${rotation} grados`;
        }
        const actionText = rotation === 0
            ? '. Enter para seleccionar y mover'
            : '. Enter para seleccionar y mover, R para girar';
        // Marcas de "Ayúdame" y del tutorial: también se oyen al recorrer el tablero.
        let markText = '';
        if (piece.classList.contains('hint-piece')) markText += '. Pieza azul: esta es la que hay que mover';
        if (piece.parentElement && piece.parentElement.classList.contains('hint-target')) markText += '. Está en el lugar amarillo: ponla aquí';

        piece.setAttribute('aria-label', `${positionText}${stateText}${markText}${actionText}`);
    }

    // La pieza que recibe el foco (teclado o puntero) pasa a ser la parada de tabulación del tablero.
    boardElement.addEventListener('focusin', (e) => {
        const piece = e.target.closest('.puzzle-piece');
        if (!piece) return;
        boardElement.querySelectorAll('.puzzle-piece[tabindex="0"]').forEach(p => p.setAttribute('tabindex', '-1'));
        piece.setAttribute('tabindex', '0');
    });

    // --- Selección de pieza (toque, clic o teclado) y botón "Girar" ---

    function setSelection(piece) {
        if (selectedPiece) {
            selectedPiece.classList.remove('selected-for-swap');
            selectedPiece.setAttribute('aria-pressed', 'false');
        }
        selectedPiece = piece;
        if (piece) {
            piece.classList.add('selected-for-swap');
            piece.setAttribute('aria-pressed', 'true');
        }
        updateRotateButton();
    }

    function pieceNumberOf(piece) {
        return parseInt(piece.parentElement.dataset.index) + 1;
    }

    function selectPiece(piece) {
        setSelection(piece);
        const rot = parseInt(piece.dataset.currentRotation) || 0;
        const rotatedText = rot === 0 ? '' : `, girada ${rot} grados`;
        // Una sola instrucción: si está girada, primero girar; si está derecha, ponerla en su lugar.
        if (rot !== 0) {
            engineFeedback('Esta pieza está de lado. Toca Girar.',
                `Pieza ${pieceNumberOf(piece)} seleccionada${rotatedText}. Está de lado: presiona R o el botón Girar. Escape cancela.`,
                'rotate-cw');
        } else {
            engineFeedback('Ahora toca donde quieres ponerla.',
                `Pieza ${pieceNumberOf(piece)} seleccionada. Muévete con las flechas y presiona Enter en otra casilla para ponerla ahí. Escape cancela.`,
                'move');
        }
        practiceAfter('select', piece);
    }

    function deselectPiece() {
        if (!selectedPiece) return;
        const number = pieceNumberOf(selectedPiece);
        setSelection(null);
        announceToScreenReader(`Pieza ${number} deseleccionada.`);
    }

    // Mueve la pieza seleccionada a una casilla por la misma vía que el arrastre.
    function moveSelectedTo(targetSlot) {
        const piece = selectedPiece;
        setSelection(null);
        return movePieceToSlot(piece, targetSlot);
    }

    // El botón solo se muestra si hay una pieza seleccionada, sin colocar y girada.
    // Va junto a la pieza (centrado sobre su borde inferior) dentro del área del tablero.
    function updateRotateButton() {
        if (!btnRotate) return;
        const piece = selectedPiece;
        const rot = piece ? (parseInt(piece.dataset.currentRotation) || 0) : 0;
        if (!piece || gameEnded || piece.classList.contains('correct') || rot === 0) {
            btnRotate.classList.add('hidden');
            return;
        }

        btnRotate.classList.remove('hidden');
        btnRotate.setAttribute('aria-label', `Girar la pieza ${pieceNumberOf(piece)}`);

        const slotRect = piece.parentElement.getBoundingClientRect();
        const areaRect = workspaceElement.getBoundingClientRect();
        const w = btnRotate.offsetWidth;
        const h = btnRotate.offsetHeight;
        const clamp = (v, max) => Math.max(0, Math.min(v, max));
        const left = slotRect.left - areaRect.left + slotRect.width / 2 - w / 2;
        const top = slotRect.bottom - areaRect.top - h / 2;
        btnRotate.style.left = `${clamp(left, areaRect.width - w)}px`;
        btnRotate.style.top = `${clamp(top, areaRect.height - h)}px`;
        // En la práctica, la tarjeta se recoloca para no tapar el botón "Girar" recién aparecido.
        if (typeof positionPractice === 'function') positionPractice();
    }

    if (btnRotate) {
        btnRotate.addEventListener('click', () => {
            const piece = selectedPiece;
            if (!piece) return;
            const hadFocus = document.activeElement === btnRotate;
            rotatePiece(piece);
            // Si el botón desaparece (pieza derecha o colocada), el foco vuelve a la pieza.
            if (hadFocus && btnRotate.classList.contains('hidden')) piece.focus();
        });
        btnRotate.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && selectedPiece) {
                e.preventDefault();
                const piece = selectedPiece;
                deselectPiece();
                piece.focus();
            }
        });
    }

    // Tocar fuera del tablero (y fuera del botón "Girar") deselecciona.
    document.addEventListener('pointerdown', (e) => {
        if (!selectedPiece) return;
        if (e.target.closest('#puzzle-board, #btn-rotate')) return;
        deselectPiece();
    });

    // Teclado de cada pieza: flechas navegan, Enter/Espacio seleccionan y mueven,
    // R gira, Escape cancela la selección.
    function handlePieceKeydown(e) {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
            handleArrowNavigation(e);
        } else if (e.key === 'Enter' || e.key === ' ') {
            handleKeyboardSelect(e);
        } else if ((e.key === 'r' || e.key === 'R') && !e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            rotatePiece(e.currentTarget);
        } else if (e.key === 'Escape' && selectedPiece) {
            e.preventDefault();
            e.stopPropagation();
            deselectPiece();
        }
    }

    function handleArrowNavigation(e) {
        if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;

        e.preventDefault();

        const currentPiece = e.target;
        const currentSlot = currentPiece.parentElement;
        if (!currentSlot || !currentSlot.classList.contains('drop-zone')) return;

        const currentIndex = parseInt(currentSlot.dataset.index);
        const currentRow = Math.floor(currentIndex / config.size);
        const currentCol = currentIndex % config.size;

        let newRow = currentRow;
        let newCol = currentCol;

        switch (e.key) {
            case 'ArrowUp':
                newRow = Math.max(0, currentRow - 1);
                break;
            case 'ArrowDown':
                newRow = Math.min(config.size - 1, currentRow + 1);
                break;
            case 'ArrowLeft':
                newCol = Math.max(0, currentCol - 1);
                break;
            case 'ArrowRight':
                newCol = Math.min(config.size - 1, currentCol + 1);
                break;
        }

        const newIndex = newRow * config.size + newCol;
        if (newIndex !== currentIndex) {
            const newSlot = slots[newIndex];
            if (newSlot && newSlot.children.length > 0) {
                newSlot.children[0].focus();
            }
        }
    }

    function addVisualCue(piece, type) {
        if(piece.querySelector('.action-indicator')) return;
        const cue = document.createElement('div');
        cue.classList.add('action-indicator');
        
        // Mano que señala (Lucide "pointer"): sirve para "toca" y para "arrastra".
        cue.innerHTML = window.iconSVG ? window.iconSVG('pointer', 'icon--lg') : '';
        if (type === 'both') cue.classList.add('pulse-dual');
        
        piece.appendChild(cue);
        setTimeout(() => { 
            if(cue.parentNode) {
                cue.style.opacity = '0';
                setTimeout(() => cue.remove(), 500); 
            }
        }, 5000);
    }

    // Gira 90° (desde el botón "Girar" o la tecla R). Una pieza ya derecha no se gira:
    // así el niño nunca la desordena por error, igual que el botón no aparece para ella.
    function rotatePiece(piece) {
        if (gameEnded || piece.classList.contains('dragging')) return;
        if (piece.classList.contains('correct')) {
            announceToScreenReader('Esta pieza ya está en su lugar.');
            return;
        }
        if ((parseInt(piece.dataset.currentRotation) || 0) === 0) {
            announceToScreenReader('Esta pieza ya está derecha. No hace falta girarla.');
            return;
        }

        const cue = piece.querySelector('.action-indicator');
        if(cue) cue.remove();
        clearHint();

        piece.classList.remove('incorrect', 'correct');

        const currentRot = (parseInt(piece.dataset.currentRotation) + 90) % 360;
        piece.dataset.currentRotation = currentRot;
        // El ángulo visual se acumula para que la animación (≤ 300 ms) siempre avance 90°
        // y no dé la vuelta hacia atrás al pasar de 270° a 0°.
        piece.dataset.visualRotation = (parseInt(piece.dataset.visualRotation) || 0) + 90;
        setPieceTransform(piece);

        if (!practice) moves++; // la práctica no cuenta movimientos
        updateStatsWithoutAnnounce();

        // Validación inmediata: girar nunca muestra equis, solo confirma el acierto.
        const result = validatePiece(piece, false);
        const number = pieceNumberOf(piece);
        if (result === 'correct') {
            playSound('success');
            engineFeedback('¡Muy bien, ya está derecha!', `¡Muy bien! La pieza ${number} ya está derecha y en su lugar.`, 'check');
            if (selectedPiece === piece) setSelection(null);
            noteProgress();
            checkCompletion();
        } else if (currentRot !== 0) {
            // Sigue de lado: la misma acción otra vez.
            engineFeedback('Una vez más.', `Pieza ${number} girada ${currentRot} grados. Una vez más: presiona R o el botón Girar.`, 'rotate-cw');
            updateRotateButton();
        } else if (selectedPiece === piece) {
            // Ya derecha y todavía elegida: lo siguiente es ponerla en su lugar.
            engineFeedback('Ahora toca donde quieres ponerla.',
                `Pieza ${number} derecha. Muévete con las flechas y presiona Enter en otra casilla para ponerla ahí.`, 'move');
            updateRotateButton(); // se oculta: la pieza ya está derecha
        } else {
            engineFeedback('¡Ya está derecha!', `Pieza ${number} derecha.`, 'check');
            updateRotateButton();
        }
        practiceAfter('rotate', piece);
    }

    // Comprueba posición y orientación de una pieza y la marca al instante.
    // Devuelve 'correct', 'rotate' (lugar correcto, falta girar) o 'wrong'.
    function validatePiece(piece, showError) {
        const slot = piece.parentElement;
        const slotIndex = parseInt(slot.dataset.index);
        const rot = parseInt(piece.dataset.currentRotation) || 0;
        const inPlace = parseInt(piece.dataset.correctIndex) === slotIndex;
        let result;

        piece.classList.remove('correct', 'incorrect');

        if (inPlace && rot === 0) {
            piece.classList.add('correct');
            result = 'correct';
        } else if (inPlace) {
            result = 'rotate';
        } else {
            if (showError) {
                piece.classList.add('incorrect');
                setTimeout(() => piece.classList.remove('incorrect'), 1200);
            }
            result = 'wrong';
        }

        updatePieceAriaLabel(piece, slotIndex, rot);
        return result;
    }

    // Retroalimentación con dos destinatarios:
    //  - childMessage: frase corta y positiva para el niño (burbuja + voz del asistente).
    //  - srMessage: texto para el lector de pantalla (región aria-live); puede llevar
    //    teclas o estados técnicos que la voz del asistente nunca lee.
    //  - icon: ícono del globo según la acción pedida ('move' mover, 'rotate-cw' girar, 'check' acierto).
    // Responde a una acción del niño: corta lo que se estaba diciendo (js/voz.js).
    // Devuelve una promesa que se resuelve cuando termina la voz (o el tiempo de lectura).
    function giveFeedback(childMessage, srMessage = childMessage, icon = null) {
        return window.Voz.decir(childMessage, { icon, sr: srMessage, interrumpir: true });
    }

    // Mensajes propios del juego al seleccionar, mover o girar. Durante el tutorial de práctica
    // no se dicen: el tutorial da su propia instrucción (una sola acción por mensaje).
    function engineFeedback(childMessage, srMessage = childMessage, icon = null) {
        if (practice) return;
        giveFeedback(childMessage, srMessage, icon);
    }

    // El asistente habla al niño sin anuncio extra (globo + voz si hay estímulo auditivo).
    function assistantSay(message, icon = null) {
        return window.Voz.decir(message, { icon, sr: false, interrumpir: true });
    }

    // Estímulo auditivo activo solo con "Solo Sonido" o "Visual y Sonido" en Ajustes.
    function audioEnabled() {
        return config.stimuli === 'sound' || config.stimuli === 'mixed';
    }

    // --- Efectos de sonido (Web Audio API): tonos cortos generados en código ---

    // Cada nota: [frecuencia en Hz, duración en segundos]
    const SOUNDS = {
        success: { wave: 'sine',     notes: [[523.25, 0.12], [783.99, 0.22]] },
        error:   { wave: 'sine',     notes: [[246.94, 0.16], [196.00, 0.26]] },
        victory: { wave: 'triangle', notes: [[523.25, 0.14], [659.25, 0.14], [783.99, 0.14], [1046.5, 0.45]] }
    };
    let audioCtx = null;

    function playSound(name) {
        const sound = SOUNDS[name];
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!sound || !AudioCtx || !audioEnabled()) return;

        try {
            if (!audioCtx) audioCtx = new AudioCtx();
            if (audioCtx.state === 'suspended') audioCtx.resume();

            let start = audioCtx.currentTime + 0.02;
            sound.notes.forEach(([freq, duration]) => {
                const osc = audioCtx.createOscillator();
                const gain = audioCtx.createGain();
                osc.type = sound.wave;
                osc.frequency.value = freq;
                // Envolvente suave (sin clics) y volumen moderado para no sobresaltar.
                gain.gain.setValueAtTime(0.0001, start);
                gain.gain.exponentialRampToValueAtTime(0.2, start + 0.02);
                gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
                osc.connect(gain);
                gain.connect(audioCtx.destination);
                osc.start(start);
                osc.stop(start + duration + 0.02);
                start += duration * 0.9;
            });
        } catch (err) {
            // Sin audio disponible: el juego sigue con la retroalimentación visual.
        }
    }

    function checkCompletion() {
        if (gameEnded || practice) return; // la práctica nunca termina la partida
        const allPieces = document.querySelectorAll('.puzzle-piece');
        if (Array.from(allPieces).every(p => p.classList.contains('correct'))) {
            gameEnded = true;
            setTimeout(endGame, 700);
        }
    }

    // Mueve una pieza a una casilla (intercambiando si está ocupada) y la valida.
    function movePieceToSlot(piece, targetSlot) {
        const originSlot = piece.parentElement;
        const other = targetSlot.children[0];

        if (other && other.classList.contains('correct')) {
            giveFeedback('Esa pieza ya está en su lugar. ¡Prueba otro espacio!');
            return false;
        }

        if (other) {
            originSlot.appendChild(other);
            resetPieceStyle(other);
        }
        targetSlot.appendChild(piece);
        resetPieceStyle(piece);

        if (!practice) moves++; // la práctica no cuenta movimientos
        updateStatsWithoutAnnounce();
        clearHint(); // el tablero cambió: el resaltado de "Ayúdame" ya no aplica

        if (other) validatePiece(other, false);
        const result = validatePiece(piece, true);

        if (result === 'correct') {
            playSound('success');
            engineFeedback('¡Muy bien, la llevaste a su lugar!',
                `¡Muy bien! La pieza ${pieceNumberOf(piece)} está en su lugar.`, 'check');
        } else if (result === 'rotate') {
            // En su lugar pero de lado: una sola acción (tocarla); al tocarla se le pide "Girar".
            engineFeedback('¡Casi! Ahora tócala para girarla.',
                '¡Casi! La pieza está en su lugar pero de lado. Presiona Enter sobre ella y luego R para girarla.', 'rotate-cw');
        } else {
            // Error amable (HU-F08 CA2): sonido suave y frase positiva, sin "no".
            if (!practice) playSound('error'); // en la práctica no suena: lo decide el tutorial
            engineFeedback('¡Buen intento! Prueba en otro lugar.',
                'Esa casilla no es la suya. ¡Buen intento! Prueba en otro lugar.');
        }

        noteProgress(); // el intercambio también pudo dejar bien colocada la otra pieza
        checkCompletion();
        practiceAfter('move', piece);
        return true;
    }

    // --- Arrastre y toque con Pointer Events (ratón, dedo y lápiz) ---

    function enablePointerControls(piece) {
        piece.addEventListener('pointerdown', handlePointerDown);
        piece.addEventListener('pointermove', handlePointerMove);
        piece.addEventListener('pointerup', handlePointerUp);
        piece.addEventListener('pointercancel', handlePointerCancel);
        piece.addEventListener('dragstart', (e) => e.preventDefault());
    }

    function setPieceTransform(piece, dx = 0, dy = 0) {
        const rot = parseInt(piece.dataset.visualRotation ?? piece.dataset.currentRotation) || 0;
        const move = (dx || dy) ? `translate(${dx}px, ${dy}px) ` : '';
        piece.style.transform = `${move}rotate(${rot}deg)`;
        // Las marcas (ícono de aviso, selección, ayuda) giran al revés para verse siempre derechas.
        piece.style.setProperty('--counter-rot', `${-rot}deg`);
    }

    function slotAtPoint(x, y) {
        return slots.find(slot => {
            const r = slot.getBoundingClientRect();
            return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
        }) || null;
    }

    function setHoveredSlot(slot) {
        if (pointerState.hoverSlot === slot) return;
        if (pointerState.hoverSlot) pointerState.hoverSlot.classList.remove('hovered');
        if (slot) slot.classList.add('hovered');
        pointerState.hoverSlot = slot;
    }

    function handlePointerDown(e) {
        if (pointerState || gameEnded) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;

        const piece = e.currentTarget;
        if (piece.classList.contains('correct')) return;

        pointerState = {
            piece,
            pointerId: e.pointerId,
            startX: e.clientX,
            startY: e.clientY,
            dragging: false,
            hoverSlot: null
        };
        // Algunos eventos sintéticos (tecnologías de apoyo, pruebas) no tienen un puntero activo:
        // sin captura, el arrastre sigue funcionando con los eventos de la propia pieza.
        try { piece.setPointerCapture(e.pointerId); } catch (err) { /* sin captura */ }

        const cue = piece.querySelector('.action-indicator');
        if (cue) cue.remove();
    }

    function handlePointerMove(e) {
        if (!pointerState || e.pointerId !== pointerState.pointerId) return;
        const { piece, startX, startY } = pointerState;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;

        if (!pointerState.dragging) {
            if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return; // por debajo del umbral sigue siendo un toque
            pointerState.dragging = true;
            setSelection(null); // al arrastrar se descarta la selección hecha con toque o teclado
            piece.classList.add('dragging');
            piece.style.transition = 'none';
        }

        e.preventDefault();
        setPieceTransform(piece, dx, dy);
        const slot = slotAtPoint(e.clientX, e.clientY);
        setHoveredSlot(slot && slot !== piece.parentElement ? slot : null);
    }

    function handlePointerUp(e) {
        if (!pointerState || e.pointerId !== pointerState.pointerId) return;
        const { piece, dragging } = pointerState;
        const target = dragging ? slotAtPoint(e.clientX, e.clientY) : null;
        endPointerInteraction();

        if (dragging) {
            if (target && target !== piece.parentElement) movePieceToSlot(piece, target);
        } else {
            handleTap(piece);
        }
    }

    // --- Mover sin arrastrar (WCAG 2.5.7): tocar una pieza y luego tocar su destino ---
    // Igual en todos los niveles, sin modos: el toque selecciona; con una pieza
    // seleccionada, tocar otra la mueve allí; tocar la misma la deselecciona.
    function handleTap(piece) {
        if (gameEnded) return;

        if (!selectedPiece) {
            selectPiece(piece);
        } else if (selectedPiece === piece) {
            deselectPiece();
        } else {
            moveSelectedTo(piece.parentElement);
        }
    }

    // Las piezas ya colocadas no reciben toques (pointer-events: none): el toque llega a su casilla.
    boardElement.addEventListener('click', (e) => {
        if (!selectedPiece || gameEnded) return;
        const slot = e.target.closest('.drop-zone');
        const piece = slot && slot.children[0];
        if (piece && piece.classList.contains('correct') && e.target === slot) {
            giveFeedback('Esa pieza ya está en su lugar. ¡Toca otra!');
        }
    });

    function handlePointerCancel(e) {
        if (!pointerState || e.pointerId !== pointerState.pointerId) return;
        endPointerInteraction();
    }

    function endPointerInteraction() {
        const { piece, pointerId } = pointerState;
        setHoveredSlot(null);
        if (piece.hasPointerCapture(pointerId)) piece.releasePointerCapture(pointerId);
        piece.classList.remove('dragging');
        piece.style.transition = '';
        setPieceTransform(piece);
        pointerState = null;
    }

    // Enter/Espacio: el mismo ciclo que el toque (seleccionar → mover / deseleccionar).
    function handleKeyboardSelect(e) {
        e.preventDefault();
        if (gameEnded) return;

        const currentPiece = e.currentTarget;
        const currentSlot = currentPiece.parentElement;
        if (!currentSlot || !currentSlot.classList.contains('drop-zone')) return;

        if (!selectedPiece && currentPiece.classList.contains('correct')) {
            announceToScreenReader('Esta pieza ya está en su lugar.');
        } else if (!selectedPiece) {
            selectPiece(currentPiece);
        } else if (selectedPiece === currentPiece) {
            deselectPiece();
        } else if (moveSelectedTo(currentSlot)) {
            currentSlot.children[0].focus(); // el foco sigue a la pieza movida
        }
    }

    function announceToScreenReader(message) {
        const announcer = document.getElementById('screen-reader-announcer');
        if (announcer) {
            announcer.textContent = '';
            setTimeout(() => {
                announcer.textContent = message;
            }, 100);
        }
    }

    // La voz la maneja js/voz.js (cola, voz española fija, desbloqueo en el primer toque).
    function stopAssistantVoice() {
        window.Voz.callar();
    }

    // --- Tutorial de práctica (HU-F01, HU-F09 CA3, HU-F04/F05/F06, HU-F10) ---
    // Una partida guiada de 2 × 2 con la imagen elegida, sin cronómetro, puntaje ni movimientos.
    // Usa el motor real: las acciones pasan por movePieceToSlot, rotatePiece, validatePiece,
    // showHelp y openReference/closeReference, que avisan a practiceAfter(). Al terminar (o al
    // saltar) empieza la partida real con la configuración elegida.
    //
    // Tablero de práctica (casilla → pieza, giro), pensado para que cada paso pida UNA sola acción:
    //  - Paso 1: la pieza 0 (casilla 2) se arrastra a la casilla 0; la pieza 1 pasa a la casilla 2.
    //  - Paso 2: la pieza 1 está derecha (no aparece "Girar"); se toca y luego la casilla 1.
    //    La pieza 2 cae así en su lugar, pero de lado (180°).
    //  - Paso 3: la pieza 2 ya está en su lugar; solo falta girarla (dos veces: "Una vez más").
    //  - Paso 4: la pieza 3 sigue de lado (90°) para que "Ayúdame" tenga algo que mostrar.

    const PRACTICE_LAYOUT = [
        { correctIndex: 1, rotation: 0 }, { correctIndex: 2, rotation: 180 },
        { correctIndex: 0, rotation: 0 }, { correctIndex: 3, rotation: 90 }
    ];
    const PRACTICE_TOTAL = 5;
    const PRACTICE_REPEAT_MS = 8000;    // sin acción: se repite la instrucción y aparece la mano
    const PRACTICE_AUTO_MS = 20000;     // sin acción: el asistente lo hace ("Mira, así se hace")
    const PRACTICE_MAX_ATTEMPTS = 2;    // intentos fallidos antes de que lo haga el asistente
    const PRACTICE_PAUSE_AFTER_VOICE_MS = 500; // pausa tras terminar la felicitación, antes del paso siguiente
    // Felicitación distinta según la acción lograda (12 palabras o menos).
    const PRACTICE_CHEERS = {
        move: '¡Muy bien, la llevaste a su lugar!',
        rotate: '¡Muy bien, ya está derecha!',
        help: '¡Muy bien, ya sabes pedir ayuda!'
    };
    const KEYS_MOVE = 'Con teclado: ve con las flechas a la pieza azul, presiona Enter, ' +
        've con las flechas hasta el lugar amarillo y presiona Enter otra vez.';
    const KEYS_SELECT = 'Con teclado: ve con las flechas a la pieza azul y presiona Enter.';
    const KEYS_PLACE = 'Ahora ve con las flechas hasta el lugar amarillo y presiona Enter.';

    const practiceLayer = document.getElementById('practice-layer');
    const practiceSpot = document.getElementById('practice-spotlight');
    const practiceHand = document.getElementById('practice-hand');
    const practiceCard = document.getElementById('practice-card');
    const btnPracticeSkip = document.getElementById('btn-practice-skip');
    const btnPracticeNext = document.getElementById('btn-practice-next');
    const btnReferenceEl = document.getElementById('btn-reference');
    const btnInstructionsMenu = document.getElementById('btn-instructions-menu');
    const practicePolicy = window.createTutorialPolicy ? window.createTutorialPolicy({
        storageKey: 'rompecabezas.tutorialVisto',
        queryParam: 'tutorial',
        // Ajuste "Mostrar el tutorial al iniciar" activado (por defecto): en cada partida nueva,
        // salvo "Jugar de nuevo" / "Reintentar". Desactivado: solo la primera vez.
        repeatOnStart: () => config.tutorial !== 'off',
        skipNow: () => isReplay
    }) : null;

    let practice = null; // estado mientras dura la práctica
    const practicePiece = (i) => document.getElementById(`piece-${i}`);
    const reducedMotion = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Pasos: qué resaltar, qué decir (una sola acción por mensaje), qué decir al tocar la pieza
    // azul, qué cuenta como hecho y cómo lo hace el asistente. icon = ícono del globo.
    const PRACTICE_STEPS = [
        {   // 1. Arrastrar (HU-F04)
            icon: 'move',
            marked: () => practicePiece(0),
            text: () => 'Arrastra la pieza azul hasta el lugar amarillo.',
            keys: () => KEYS_MOVE,
            selectedText: '¡Bien! Ahora toca el lugar amarillo.',
            selectedKeys: KEYS_PLACE,
            spot: () => workspaceElement,
            focus: () => practicePiece(0),
            mark: () => markHint(practicePiece(0), slots[0]),
            gesture: () => ({ type: 'drag', from: practicePiece(0), to: slots[0] }),
            done: () => practicePiece(0).parentElement === slots[0],
            demo: async () => { movePieceToSlot(practicePiece(0), slots[0]); }
        },
        {   // 2. Tocar la pieza y luego su lugar (HU-F06). La pieza está derecha: no hay "Girar".
            icon: 'move',
            marked: () => practicePiece(1),
            text: () => 'Toca la pieza azul.',
            keys: () => KEYS_SELECT,
            selectedText: '¡Bien! Ahora toca el lugar amarillo.',
            selectedKeys: KEYS_PLACE,
            spot: () => workspaceElement,
            focus: () => practicePiece(1),
            mark: () => markHint(practicePiece(1), slots[1]),
            gesture: () => ({ type: 'tap2', from: practicePiece(1), to: slots[1] }),
            done: () => practicePiece(1).parentElement === slots[1],
            demo: async () => {
                setSelection(practicePiece(1));
                await wait(700);
                if (practice) moveSelectedTo(slots[1]);
            }
        },
        {   // 3. Girar (HU-F05). La pieza ya está en su lugar: la única acción posible es girar.
            icon: 'rotate-cw',
            marked: () => practicePiece(2),
            text: () => 'La pieza azul está de lado. Tócala.',
            keys: () => 'Con teclado: ve con las flechas a la pieza azul y presiona R.',
            selectedText: 'Ahora toca el botón Girar.',
            selectedKeys: 'Presiona R o el botón Girar.',
            spot: () => workspaceElement,
            focus: () => practicePiece(2),
            mark: () => markHint(practicePiece(2), null),
            gesture: () => ({ type: 'tap2', from: practicePiece(2), to: practicePiece(2), toBottom: true }),
            done: () => practicePiece(2).classList.contains('correct'),
            demo: async () => {
                setSelection(practicePiece(2));
                for (let i = 0; i < 4 && practice && !practicePiece(2).classList.contains('correct'); i++) {
                    await wait(800);
                    if (practice) rotatePiece(practicePiece(2));
                }
            }
        },
        {   // 4. "¿Cómo debe quedar?" y "Ayúdame" (HU-F09, HU-F10), en tres partes
            text: (sub) => [
                'Toca ¿Cómo debe quedar? para ver la figura completa.',
                'Mírala bien y toca Cerrar.',
                'Ahora toca Ayúdame para ver dónde va una pieza.'][sub],
            keys: (sub) => [
                'Con teclado: presiona Tab hasta ¿Cómo debe quedar? y luego Enter.',
                'Con teclado: presiona Enter en Cerrar o la tecla Escape.',
                'Con teclado: presiona Tab hasta Ayúdame y luego Enter.'][sub],
            spot: (sub) => [btnReferenceEl, document.getElementById('reference-dialog'), btnHelp][sub],
            focus: (sub) => [btnReferenceEl, null, btnHelp][sub],
            mark: () => {},
            gesture: (sub) => ({ type: 'point', to: [btnReferenceEl, document.getElementById('btn-reference-close'), btnHelp][sub] }),
            demo: async () => {
                if (practice.sub === 0) { openReference(); await wait(1500); }
                if (practice && practice.sub === 1) { closeReference(); await wait(700); }
                if (practice && practice.sub === 2) showHelp();
            }
        },
        {   // 5. Dónde está el menú (solo informativo)
            text: () => 'Aquí está el menú: pausa, instrucciones y salir.',
            keys: () => 'El menú está arriba a la izquierda. Presiona ¡A jugar! para empezar la partida.',
            spot: () => btnMenuToggle,
            focus: () => btnPracticeNext,
            mark: () => {},
            gesture: () => ({ type: 'point', to: btnMenuToggle }),
            demo: async () => finishPractice(false)
        }
    ];

    const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

    function shouldShowTutorial() {
        return !!practicePolicy && practicePolicy.shouldShow();
    }

    // Disposición del tablero: [{ correctIndex, rotation, visual? }] por casilla.
    function readArrangement() {
        return slots.map(slot => {
            const p = slot.firstElementChild;
            return { correctIndex: +p.dataset.correctIndex, rotation: +p.dataset.currentRotation, visual: +p.dataset.visualRotation };
        });
    }

    function applyArrangement(arrangement) {
        setSelection(null);
        clearHint();
        arrangement.forEach((item, slotIndex) => {
            const piece = document.getElementById(`piece-${item.correctIndex}`);
            slots[slotIndex].appendChild(piece);
            resetPieceStyle(piece);
            piece.dataset.currentRotation = item.rotation;
            piece.dataset.visualRotation = item.visual ?? item.rotation;
            setPieceTransform(piece);
        });
        slots.forEach(slot => validatePiece(slot.firstElementChild, false));
        // Foco itinerante: una sola parada de tabulación en el tablero.
        boardElement.querySelectorAll('.puzzle-piece').forEach(p => p.setAttribute('tabindex', '-1'));
        slots[0].firstElementChild.setAttribute('tabindex', '0');
        document.querySelectorAll('.action-indicator').forEach(cue => cue.remove());
        updateRotateButton();
    }

    // Empieza la práctica. resume = true si se pidió desde el menú a mitad de partida:
    // se guarda el tablero real y se restaura al terminar.
    function startPractice({ resume = false } = {}) {
        if (practice || !practiceLayer) {
            if (!practice && !resume) startGame();
            return;
        }
        const saved = resume ? {
            arrangement: readArrangement(),
            timerWasRunning: lastTick !== null,
            ended: gameEnded
        } : null;
        stopTimer();
        clearTimeout(idleTimer);
        if (pointerState) endPointerInteraction();
        closeReference(false);
        if (!sideMenuOverlay.classList.contains('hidden')) closeSideMenu();
        hideTimeWarning();

        practice = { step: 0, sub: 0, attempts: 0, timers: [], realConfig: config, saved,
            snapshot: null, busy: false, demo: false };
        gameEnded = false;
        config = { ...practice.realConfig, size: 2, difficulty: 'hard' };
        setupBoardDimensions();
        generatePuzzle();
        setupBoardDimensions();
        applyArrangement(PRACTICE_LAYOUT);
        gameInstruction.textContent = 'Práctica';
        const boardInstruction = document.getElementById('board-instruction');
        if (boardInstruction) boardInstruction.textContent = 'Práctica: sigue los pasos';

        btnMenuToggle.inert = true; // el menú solo se muestra en el último paso
        practiceLayer.classList.remove('hidden');
        practiceCard.classList.remove('hidden');
        goToPracticeStep(0);
    }

    function goToPracticeStep(index) {
        if (!practice) return;
        if (index >= PRACTICE_TOTAL) { finishPractice(false); return; }
        Object.assign(practice, { step: index, sub: 0, attempts: 0, busy: false, demo: false });
        practice.snapshot = readArrangement();

        // Solo se puede usar lo que el paso necesita (el velo oscuro no bloquea toques).
        const boardStep = index <= 2;
        workspaceElement.inert = !boardStep;
        btnReferenceEl.inert = index !== 3;
        btnHelp.inert = index !== 3;
        btnPracticeNext.classList.toggle('hidden', index !== 4);
        document.getElementById('practice-cheer').classList.add('hidden');
        clearHint();
        PRACTICE_STEPS[index].mark();
        showPracticeInstruction({ speakIt: true });
    }

    // Muestra (y dice, y anuncia) la instrucción del paso o subpaso actual.
    function showPracticeInstruction({ speakIt }) {
        const step = PRACTICE_STEPS[practice.step];
        const text = step.text(practice.sub);
        document.getElementById('practice-step').textContent = `Práctica · Paso ${practice.step + 1} de ${PRACTICE_TOTAL}`;
        document.getElementById('practice-text').textContent = text;
        positionPractice({ scroll: true });
        if (practice.demo) return; // mientras el asistente hace la acción, no se repite la instrucción
        const srText = `Práctica, paso ${practice.step + 1} de ${PRACTICE_TOTAL}. ${text} ` +
            `${markedPlacesText()} ${step.keys(practice.sub)} Para saltar la práctica, presiona Escape.`;
        if (speakIt) {
            // En cola: espera a que termine lo que el asistente esté diciendo (no lo corta).
            window.Voz.decir(text, { icon: step.icon || null, sr: srText });
        } else {
            window.Voz.mostrar(text, { icon: step.icon || null });
            announceToScreenReader(srText);
        }
        const focusTarget = step.focus(practice.sub);
        if (focusTarget && !focusTarget.closest('[inert]')) focusTarget.focus({ preventScroll: true });
        restartPracticeTimers();
    }

    // Coloca el foco de luz y la tarjeta. La tarjeta nunca tapa lo resaltado ni las marcas
    // "Esta pieza" (azul) y "Ponla aquí" (amarillo). Si "Ayúdame" ya marcó pieza y destino,
    // el foco de luz abarca también el tablero: así las marcas quedan sobre el velo oscuro.
    function positionPractice({ scroll = false } = {}) {
        if (!practice || !window.placeTutorialCard) return;
        const target = PRACTICE_STEPS[practice.step].spot(practice.sub);
        if (!target) return;
        const marks = Array.from(document.querySelectorAll('.puzzle-piece.hint-piece, .drop-zone.hint-target'));
        const targets = marks.length && !workspaceElement.contains(target) ? [target, workspaceElement] : [target];
        // Lo que el niño debe tocar en este paso (pieza, lugar, Girar, Cerrar, Ayúdame…) tampoco se tapa.
        const step = PRACTICE_STEPS[practice.step];
        const gesture = step.gesture ? step.gesture(practice.sub) : null;
        const toTouch = [gesture && gesture.from, gesture && gesture.to, btnRotate && !btnRotate.classList.contains('hidden') ? btnRotate : null]
            .filter(el => el instanceof Element);
        window.placeTutorialCard(targets, practiceSpot, practiceCard, { scroll, avoid: [...marks, ...toTouch] });
    }

    function clearPracticeTimers() {
        if (!practice) return;
        practice.timers.forEach(clearTimeout);
        practice.timers = [];
    }

    // 8 s sin acción: instrucción otra vez y la mano. 20 s: lo hace el asistente.
    function restartPracticeTimers() {
        clearPracticeTimers();
        practice.timers.push(setTimeout(repeatPracticeInstruction, PRACTICE_REPEAT_MS));
        practice.timers.push(setTimeout(practiceDemo, PRACTICE_AUTO_MS));
    }

    function repeatPracticeInstruction() {
        if (!practice || practice.busy) return;
        const step = PRACTICE_STEPS[practice.step];
        const text = step.text(practice.sub);
        window.Voz.decir(text, { icon: step.icon || null, sr: `${text} ${markedPlacesText()} ${step.keys(practice.sub)}` });
        playPracticeGesture();
    }

    // --- Mano que muestra el gesto (SVG). Con prefers-reduced-motion se queda quieta. ---

    function pointOf(el, { bottom = false } = {}) {
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: bottom ? r.bottom - 6 : r.top + r.height / 2 };
    }

    function hidePracticeHand() {
        practiceHand.getAnimations?.().forEach(a => a.cancel());
        practiceHand.classList.add('hidden');
    }

    async function playPracticeGesture() {
        if (!practice) return;
        const g = PRACTICE_STEPS[practice.step].gesture(practice.sub);
        if (!g || !g.to) return;
        const to = pointOf(g.to, { bottom: g.toBottom });
        const from = g.from ? pointOf(g.from) : to;
        const at = (p, scale = 1) => ({ left: `${p.x}px`, top: `${p.y}px`, transform: `translate(-30%, -15%) scale(${scale})` });
        practiceHand.classList.remove('hidden');

        if (reducedMotion() || !practiceHand.animate) {
            // Sin animación: la mano queda sobre la pieza y el destino ya dice "Aquí".
            Object.assign(practiceHand.style, at(g.type === 'point' ? to : from));
            await wait(2500);
            hidePracticeHand();
            return;
        }
        const frames = {
            drag: [at(from), at(from, 0.85), at(to, 0.85), at(to)],
            tap2: [at(from), at(from, 0.8), at(from), at(to), at(to, 0.8), at(to)],
            point: [at(to), at(to, 0.8), at(to), at(to, 0.8), at(to)]
        }[g.type];
        const animation = practiceHand.animate(frames, { duration: 1400, easing: 'ease-in-out', iterations: 2 });
        try { await animation.finished; } catch (err) { /* cancelada */ }
        hidePracticeHand();
    }

    // 2 intentos fallidos o 20 s sin acción: el asistente hace la acción con las funciones reales.
    async function practiceDemo() {
        if (!practice || practice.busy || practice.demo) return;
        practice.demo = true;
        clearPracticeTimers();
        const stepIndex = practice.step;
        assistantSay('Mira, así se hace.');
        announceToScreenReader('Mira, así se hace. El asistente hace este paso por ti.');
        await playPracticeGesture();
        // Si el niño lo hizo mientras miraba la mano, ya se está celebrando: no se repite.
        if (!practice || practice.step !== stepIndex || practice.busy) return;
        await PRACTICE_STEPS[stepIndex].demo();
    }

    // Repite con calma la instrucción del paso (sin contarlo como error).
    function repeatPracticeCalmly() {
        if (!practice) return;
        const step = PRACTICE_STEPS[practice.step];
        const text = step.text(practice.sub);
        giveFeedback(text, `${text} ${markedPlacesText()} ${step.keys(practice.sub)}`, step.icon || null);
        restartPracticeTimers();
    }

    // Aviso de las funciones del juego: 'select', 'move', 'rotate', 'help', 'reference-open',
    // 'reference-close'. En la práctica el juego no habla por su cuenta (engineFeedback): habla aquí.
    function practiceAfter(type, piece) {
        if (!practice || practice.busy) return;
        const index = practice.step;

        if (index <= 2) {
            const step = PRACTICE_STEPS[index];
            const marked = step.marked();

            // Tocar la pieza azul: una sola instrucción nueva. Tocar otra: se suelta y se repite.
            if (type === 'select') {
                if (piece === marked) {
                    giveFeedback(step.selectedText, `${step.selectedText} ${markedPlacesText()} ${step.selectedKeys}`, step.icon);
                    restartPracticeTimers();
                } else {
                    setSelection(null);
                    repeatPracticeCalmly();
                }
                return;
            }
            if (type !== 'move' && type !== 'rotate') return;
            if (step.done()) { celebratePractice(type); return; }

            // Paso de girar: un giro de la pieza azul que todavía no la endereza es progreso.
            if (index === 2 && type === 'rotate' && piece === marked) {
                practice.snapshot = readArrangement();
                giveFeedback('Una vez más.', 'Una vez más. Presiona R o el botón Girar.', 'rotate-cw');
                restartPracticeTimers();
                return;
            }

            // Lo pedido salió mal (la pieza azul fue a otro lugar): "Casi" y cuenta como intento.
            // Cualquier otra acción (otra pieza, girar en un paso de mover): no es error; se repite
            // con calma la instrucción. En los dos casos el tablero vuelve a como estaba.
            const wrongTry = index <= 1 && type === 'move' && piece === marked;
            practice.busy = true;
            clearPracticeTimers();
            if (wrongTry) {
                practice.attempts++;
                giveFeedback('Casi, inténtalo otra vez.', 'Casi, inténtalo otra vez. La pieza vuelve a su lugar.', step.icon);
            }
            setTimeout(() => {
                if (!practice) return;
                applyArrangement(practice.snapshot);
                step.mark();
                practice.busy = false;
                if (wrongTry && practice.attempts >= PRACTICE_MAX_ATTEMPTS) practiceDemo();
                else if (wrongTry) restartPracticeTimers();
                else repeatPracticeCalmly();
            }, 900);
        } else if (index === 3) {
            if (type === 'reference-open' && practice.sub === 0) { practice.sub = 1; showPracticeInstruction({ speakIt: false }); }
            else if (type === 'reference-close' && practice.sub === 1) {
                practice.sub = 2;
                showPracticeInstruction({ speakIt: true });
            }
            else if (type === 'help' && practice.sub === 2) celebratePractice('help');
        }
    }

    // Felicitación distinta para cada acción: mover, girar o pedir ayuda.
    function celebratePractice(type) {
        if (!practice) return;
        practice.busy = true;
        clearPracticeTimers();
        hidePracticeHand();
        const phrase = PRACTICE_CHEERS[type] || PRACTICE_CHEERS.move;
        const cheer = document.getElementById('practice-cheer');
        cheer.querySelector('.practice-cheer-text').textContent = phrase;
        cheer.classList.remove('hidden');
        // La felicitación agranda la tarjeta y "Ayúdame" acaba de marcar pieza y destino:
        // se recoloca para no tapar nada.
        positionPractice();
        // Mover y girar ya sonaron con el acierto del juego; la ayuda suena aquí.
        if (type === 'help') playSound('success');
        // Se avanza cuando la voz termina de felicitar (o tras el tiempo de lectura si no hay voz),
        // más una pausa corta: la felicitación nunca se corta. La celebración visual sigue mientras.
        // Tras "Ayúdame" la felicitación espera en cola (no corta la explicación de la ayuda);
        // tras mover o girar responde a la acción y corta la instrucción que estuviera sonando.
        const step = practice.step;
        window.Voz.decir(phrase, { icon: 'check', sr: `${phrase} Pasamos al siguiente paso.`, interrumpir: type !== 'help' })
            .then(() => wait(PRACTICE_PAUSE_AFTER_VOICE_MS))
            .then(() => {
                if (practice && practice.step === step && practice.busy) goToPracticeStep(step + 1);
            });
    }

    // "¡A jugar!", "Saltar" y Escape: termina la práctica y empieza (o retoma) la partida real.
    function finishPractice() {
        if (!practice) return;
        const { realConfig, saved } = practice;
        clearPracticeTimers();
        hidePracticeHand();
        practice = null;
        if (practicePolicy) practicePolicy.markSeen();
        stopAssistantVoice();
        closeReference(false);
        clearHint();
        practiceLayer.classList.add('hidden');
        practiceCard.classList.add('hidden');
        [workspaceElement, btnReferenceEl, btnHelp, btnMenuToggle].forEach(el => { el.inert = false; });

        config = realConfig;
        setupBoardDimensions();
        generatePuzzle();
        setupBoardDimensions();

        if (saved) {
            // Repetida desde el menú: vuelve el tablero tal como estaba y el tiempo sigue.
            applyArrangement(saved.arrangement);
            placedRecord = document.querySelectorAll('.puzzle-piece.correct').length;
            gameEnded = saved.ended;
            focusBack(btnMenuToggle, btnMenuToggle);
            if (!gameEnded) {
                if (saved.timerWasRunning && !isPaused) startTimer();
                restartHelpTimer();
                assistantSay('¡Sigamos jugando!');
            }
        } else {
            startGame();
            const firstPiece = boardElement.querySelector('.puzzle-piece[tabindex="0"]');
            if (firstPiece) firstPiece.focus({ preventScroll: true });
        }
    }

    if (btnPracticeSkip) btnPracticeSkip.addEventListener('click', () => finishPractice());
    if (btnPracticeNext) btnPracticeNext.addEventListener('click', () => finishPractice());
    // Escape = Saltar (salvo que lo use otra cosa: cerrar la imagen, deseleccionar una pieza…).
    document.addEventListener('keydown', (e) => {
        if (practice && e.key === 'Escape' && !e.defaultPrevented) {
            e.preventDefault();
            finishPractice();
        }
    });
    window.addEventListener('scroll', () => positionPractice(), { passive: true });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => positionPractice());
    if (btnInstructionsMenu) btnInstructionsMenu.addEventListener('click', () => startPractice({ resume: true }));

    function resetPieceStyle(piece) {
        piece.style.position = 'relative';
        piece.style.left = '0';
        piece.style.top = '0';
        piece.style.width = '100%';
        piece.style.height = '100%';
        piece.classList.remove('incorrect', 'correct');
    }

    // --- Sugerencia de ayuda tras 20 s sin progreso (HU-F10 CA3) ---

    function restartHelpTimer() {
        clearTimeout(idleTimer);
        if (gameEnded || practice) return; // en la práctica guía su propio temporizador
        idleTimer = setTimeout(suggestHelp, HELP_SUGGESTION_MS);
    }

    function suggestHelp() {
        if (gameEnded || isPaused) return;
        // No responde a una acción: espera su turno en la cola, sin cortar nada.
        window.Voz.decir('¿Necesitas ayuda? Toca Ayúdame.',
            { sr: '¿Necesitas ayuda? Usa el botón Ayúdame, debajo del tablero.' });
    }

    // Progreso = hay más piezas bien colocadas que antes. Tocar, seleccionar o mover
    // sin acertar no reinicia la cuenta.
    function noteProgress() {
        const placed = document.querySelectorAll('.puzzle-piece.correct').length;
        if (placed > placedRecord) {
            placedRecord = placed;
            restartHelpTimer();
        }
    }

    // Globo del asistente: texto y, si se indica, el ícono de la acción pedida
    // ('move' = mover, 'rotate-cw' = girar, el mismo del botón "Girar"; 'check' = acierto).
    // Solo visual (sin voz ni anuncio); el globo, con su botón "Escuchar", lo arma js/voz.js.
    function updateMascotMessage(message, icon = null) {
        if (mascotText) window.Voz.mostrar(message, { icon });
    }

    function updateStatsWithoutAnnounce() {
        if(moveCountDisplay) {
            moveCountDisplay.textContent = moves;
        }
    }

    // --- "Ayúdame" (HU-F10): muestra una pieza que falta y la casilla donde va ---
    // Validación automática: ya no hay botón "Comprobar"; la partida termina sola (checkCompletion).

    // Marcas "Esta pieza" (azul, .hint-piece) y "Ponla aquí" (amarillo, .hint-target):
    // las usan "Ayúdame" y el tutorial de práctica, para que el niño reconozca lo aprendido.
    function clearHint() {
        clearTimeout(hintTimeout);
        const hadMarks = document.querySelector('.hint-piece, .hint-target');
        document.querySelectorAll('.hint-piece').forEach(el => el.classList.remove('hint-piece'));
        document.querySelectorAll('.hint-target').forEach(el => el.classList.remove('hint-target'));
        if (hadMarks) refreshPieceLabels();
    }

    function markHint(piece, targetSlot) {
        piece.classList.add('hint-piece');
        if (targetSlot && targetSlot !== piece.parentElement) targetSlot.classList.add('hint-target');
        refreshPieceLabels();
    }

    // El nombre de cada pieza dice también si está marcada en azul o si está en el lugar amarillo.
    function refreshPieceLabels() {
        slots.forEach((slot, index) => {
            const piece = slot.firstElementChild;
            if (piece) updatePieceAriaLabel(piece, index, parseInt(piece.dataset.currentRotation) || 0);
        });
    }

    function cellText(slotIndex) {
        return `fila ${Math.floor(slotIndex / config.size) + 1}, columna ${(slotIndex % config.size) + 1}`;
    }

    // Para el lector de pantalla: dónde están la pieza azul y el lugar amarillo.
    function markedPlacesText() {
        const piece = document.querySelector('.puzzle-piece.hint-piece');
        const target = document.querySelector('.drop-zone.hint-target');
        let text = '';
        if (piece) text += `La pieza azul está en la ${cellText(parseInt(piece.parentElement.dataset.index))}.`;
        if (target) text += ` El lugar amarillo está en la ${cellText(parseInt(target.dataset.index))}.`;
        return text.trim();
    }

    function showHelp() {
        if (gameEnded) return;
        clearHint();

        const pending = Array.from(document.querySelectorAll('.puzzle-piece:not(.correct)'));
        // Primero una pieza fuera de su casilla (la seleccionada, si es una de ellas);
        // si todas están en su casilla, una que solo necesite girar.
        const misplaced = pending.filter(p => parseInt(p.dataset.correctIndex) !== parseInt(p.parentElement.dataset.index));
        const piece = misplaced.includes(selectedPiece) ? selectedPiece : (misplaced[0] || pending[0]);
        if (!piece) return;

        if (!practice) hintsUsed++; // la práctica no afecta el puntaje
        const targetSlot = slots[parseInt(piece.dataset.correctIndex)];
        const onlyRotate = targetSlot === piece.parentElement;
        markHint(piece, onlyRotate ? null : targetSlot);
        hintTimeout = setTimeout(clearHint, 4000);

        // Los mismos colores y palabras que en el tutorial: pieza azul, lugar amarillo.
        if (onlyRotate) {
            giveFeedback('La pieza azul está de lado. Tócala para girarla.',
                `Ayuda: ${markedPlacesText()} Ya está en su lugar; solo falta girarla con R o el botón Girar.`, 'rotate-cw');
        } else {
            giveFeedback('Lleva la pieza azul al lugar amarillo.',
                `Ayuda: ${markedPlacesText()} Lleva la pieza azul al lugar amarillo.`, 'move');
        }
        practiceAfter('help');
    }

    if (btnHelp) btnHelp.addEventListener('click', showHelp);

    if(btnMenuToggle) {
        btnMenuToggle.addEventListener('click', () => {
            openSideMenu();
        });
    }

    if(btnMenuClose) {
        btnMenuClose.addEventListener('click', () => {
            closeSideMenu();
        });
    }

    function openSideMenu() {
        setPageInert(true);
        sideMenuOverlay.classList.remove('hidden');
        sideMenuOverlay.setAttribute('aria-hidden', 'false');
        btnMenuToggle.setAttribute('aria-expanded', 'true');

        const menuTitle = document.getElementById('menu-title');
        if (menuTitle) {
            if (!menuTitle.hasAttribute('tabindex')) {
                menuTitle.setAttribute('tabindex', '-1');
            }
            setTimeout(() => menuTitle.focus(), 100);
        }
        
        announceToScreenReader("Menú de opciones abierto");
    }

    function closeSideMenu() {
        sideMenuOverlay.classList.add('hidden');
        sideMenuOverlay.setAttribute('aria-hidden', 'true');
        btnMenuToggle.setAttribute('aria-expanded', 'false');
        setPageInert(false);

        if (btnMenuToggle) {
            btnMenuToggle.focus();
        }
    }

    if(sideMenuOverlay) {
        trapModalKeys(sideMenuOverlay, closeSideMenu);
        sideMenuOverlay.addEventListener('click', (e) => {
            if (e.target === sideMenuOverlay) closeSideMenu();
        });
    }

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && !sideMenuOverlay.classList.contains('hidden')) {
            closeSideMenu();
        }
    });

    function formatTime(totalSeconds) {
        const mins = Math.floor(totalSeconds / 60).toString().padStart(2, '0');
        const secs = (totalSeconds % 60).toString().padStart(2, '0');
        return `${mins}:${secs}`;
    }

    function elapsedSeconds() {
        return Math.floor(elapsedMs / 1000);
    }

    // Inicia o reanuda el cronómetro. Solo suma el tiempo entre ticks mientras está en marcha,
    // así que el rato en pausa no cuenta.
    function startTimer() {
        if (lastTick !== null) return;
        const baseLimit = { '3min': 180, '5min': 300 }[config.time] || null;
        timeLimit = baseLimit === null ? null : baseLimit + extraSeconds;
        lastTick = Date.now();
        timerInterval = setInterval(tickTimer, 250);
        renderTimer();
    }

    function stopTimer() {
        if (lastTick === null) return;
        elapsedMs += Date.now() - lastTick;
        lastTick = null;
        clearInterval(timerInterval);
        renderTimer();
    }

    function tickTimer() {
        const now = Date.now();
        elapsedMs += now - lastTick;
        lastTick = now;
        renderTimer();

        if (timeLimit === null || gameEnded) return;
        const remaining = timeLimit - elapsedSeconds();

        if (remaining <= 0) {
            handleTimeUp();
        } else if (warningsGiven < TIME_WARNINGS.length && remaining <= TIME_WARNINGS[warningsGiven]) {
            // Si se saltó algún umbral (pestaña en segundo plano), avisa solo del más cercano.
            while (warningsGiven < TIME_WARNINGS.length && remaining <= TIME_WARNINGS[warningsGiven]) warningsGiven++;
            const secs = TIME_WARNINGS[warningsGiven - 1];
            const badge = timerDisplay ? timerDisplay.closest('.timer-badge') : null;
            if (badge) badge.classList.add('timer-warning');
            showTimeWarning(`¡Quedan ${secs} segundos!`);
            window.Voz.decir(`¡Quedan ${secs} segundos! Tú puedes.`); // en cola, sin cortar
        }
    }

    // Aviso visual grande y temporal; el texto para el lector de pantalla va por la región aria-live.
    let timeWarningTimeout;
    function showTimeWarning(text) {
        const banner = document.getElementById('time-warning');
        if (!banner) return;
        banner.querySelector('.time-warning-text').textContent = text;
        banner.classList.remove('hidden');
        clearTimeout(timeWarningTimeout);
        timeWarningTimeout = setTimeout(hideTimeWarning, 6000);
    }

    function hideTimeWarning() {
        const banner = document.getElementById('time-warning');
        clearTimeout(timeWarningTimeout);
        if (banner) banner.classList.add('hidden');
    }

    // Modo libre: cuenta hacia arriba. Modo cronometrado: cuenta hacia atrás.
    function renderTimer() {
        if (!timerDisplay) return;
        const shown = timeLimit === null
            ? elapsedSeconds()
            : Math.max(0, timeLimit - elapsedSeconds());
        timerDisplay.textContent = formatTime(shown);
    }

    function endGame() {
        stopTimer();
        clearTimeout(idleTimer);
        setSelection(null);
        clearHint();
        const seconds = elapsedSeconds();
        const finalTime = formatTime(seconds);
        if(finalTimeDisplay) finalTimeDisplay.textContent = finalTime;
        if(finalMovesDisplay) finalMovesDisplay.textContent = moves;

        const score = calculateScore(seconds);
        const difficultyLabel = { easy: 'Fácil', medium: 'Medio', hard: 'Difícil' }[config.difficulty] || config.difficulty;
        const finalScoreDisplay = document.getElementById('final-score');
        const finalDifficultyDisplay = document.getElementById('final-difficulty');
        if (finalScoreDisplay) finalScoreDisplay.textContent = score;
        if (finalDifficultyDisplay) finalDifficultyDisplay.textContent = `${difficultyLabel} (${config.size} x ${config.size})`;

        closeReference(false);

        if (!sideMenuOverlay.classList.contains('hidden')) closeSideMenu();

        hideTimeWarning();
        openVictory();

        const victoryMessage = `¡Felicidades! Completaste el rompecabezas en ${finalTime} con ${moves} movimientos. Tu puntaje es ${score} puntos en dificultad ${difficultyLabel}.`;
        playSound('victory');
        // Pantalla final: el globo de la felicitación (con su botón "Escuchar").
        window.Voz.decir('¡Lo lograste! ¡Eres un campeón!', {
            bubble: document.querySelector('.victory-bubble'),
            sr: victoryMessage,
            interrumpir: true
        });
    }

    // --- Confirmaciones propias del juego (reemplazan a confirm()) ---
    // "Salir al inicio" y "Volver a revisión" usan la misma ventana: el cronómetro se detiene,
    // "Seguir jugando" va destacado y recibe el foco, y Escape o tocar fuera vuelven al juego.

    const exitOverlay = document.getElementById('exit-overlay');
    const backOverlay = document.getElementById('back-overlay');
    let openConfirm = null;          // { overlay } de la confirmación abierta
    let confirmTimerWasRunning = false;
    let confirmFocusBack = null;

    function openConfirmDialog(overlay, safeButton, srMessage) {
        if (!overlay || openConfirm) return;
        // Partida terminada: no hay avance que perder, así que no se pregunta.
        if (gameEnded && !timeUpActive) {
            window.location.href = overlay.dataset.destination;
            return;
        }
        confirmFocusBack = document.activeElement;
        confirmTimerWasRunning = lastTick !== null;
        stopTimer();
        clearTimeout(idleTimer);
        stopAssistantVoice();
        if (!sideMenuOverlay.classList.contains('hidden')) closeSideMenu();
        openConfirm = overlay;
        showOverlay(overlay, safeButton); // el foco empieza en la opción segura
        announceToScreenReader(srMessage);
    }

    function closeConfirmDialog() {
        if (!openConfirm) return;
        hideOverlay(openConfirm);
        openConfirm = null;
        // Se abrió desde el menú lateral (ya cerrado): el foco vuelve al botón "Menú".
        focusBack(confirmFocusBack, btnMenuToggle);
        if (!gameEnded) {
            if (confirmTimerWasRunning && !isPaused) startTimer();
            restartHelpTimer();
        }
        announceToScreenReader('¡Seguimos jugando!');
    }

    function setupConfirmDialog(overlay, cancelId, confirmId, destination) {
        if (!overlay) return;
        overlay.dataset.destination = destination;
        trapModalKeys(overlay, closeConfirmDialog);
        overlay.addEventListener('click', (e) => { if (e.target === overlay) closeConfirmDialog(); });
        const btnCancel = document.getElementById(cancelId);
        const btnConfirm = document.getElementById(confirmId);
        if (btnCancel) btnCancel.addEventListener('click', closeConfirmDialog);
        if (btnConfirm) btnConfirm.addEventListener('click', () => window.location.href = destination);
    }

    setupConfirmDialog(exitOverlay, 'btn-exit-cancel', 'btn-exit-confirm', 'index.html');
    setupConfirmDialog(backOverlay, 'btn-back-cancel', 'btn-back-confirm', 'revision.html');

    if (btnCancelGame) btnCancelGame.addEventListener('click', () => openConfirmDialog(exitOverlay,
        document.getElementById('btn-exit-cancel'),
        '¿Salir del juego? Si sales ahora, perderás el avance de este rompecabezas.'));
    if (btnBackMenu) btnBackMenu.addEventListener('click', () => openConfirmDialog(backOverlay,
        document.getElementById('btn-back-cancel'),
        '¿Volver a revisión? Si vuelves ahora, perderás el avance de este rompecabezas.'));
    
    if (btnMenu) btnMenu.addEventListener('click', () => window.location.href = 'index.html');
    const btnOtherImage = document.getElementById('btn-other-image');
    if (btnOtherImage) btnOtherImage.addEventListener('click', () => window.location.href = 'seleccion.html');
    if (btnReplay) btnReplay.addEventListener('click', () => window.location.href = REPLAY_URL);

    // --- Pantalla de felicitación ---
    // Tab no sale del diálogo. Escape la cierra y deja ver el tablero completo;
    // el botón "Ver resultados" la vuelve a abrir (HU-NF04 CA3).
    const btnShowResults = document.getElementById('btn-show-results');

    // El asistente de la felicitación es otro contenedor data-avatar: js/avatar.js lo dibuja
    // con el avatar elegido desde la carga, así que ya no se mueve de un lado a otro.
    function openVictory() {
        if (!victoryModal) return;
        // El juego que queda detrás deja de ser alcanzable con teclado y lector de pantalla.
        setPageInert(true);
        victoryModal.classList.remove('hidden');
        victoryModal.setAttribute('aria-hidden', 'false');
        // El foco va al título: el lector anuncia el diálogo y el siguiente Tab llega al primer botón.
        const victoryTitle = document.getElementById('victory-title');
        if (victoryTitle) setTimeout(() => victoryTitle.focus(), 100);
    }

    function closeVictory() {
        if (!victoryModal || victoryModal.classList.contains('hidden')) return;
        victoryModal.classList.add('hidden');
        victoryModal.setAttribute('aria-hidden', 'true');
        setPageInert(false);
        // Con la partida terminada, "¿Cómo debe quedar?" y "Ayúdame" ya no sirven:
        // en su lugar queda "Ver resultados" (sigue habiendo máximo 3 acciones).
        ['btn-reference', 'btn-help'].forEach(id => document.getElementById(id)?.classList.add('hidden'));
        if (btnShowResults) {
            btnShowResults.classList.remove('hidden');
            btnShowResults.focus();
        }
        announceToScreenReader('Este es tu rompecabezas completo. Usa Ver resultados para volver a la felicitación.');
    }

    if (victoryModal) trapModalKeys(victoryModal, closeVictory);
    if (btnShowResults) btnShowResults.addEventListener('click', openVictory);

    // Si falta la imagen del anillo, se usa el de CSS.
    const victoryRing = document.getElementById('victory-ring');
    const victoryRingImg = victoryRing ? victoryRing.querySelector('img') : null;
    if (victoryRingImg) {
        const useCssRing = () => victoryRing.classList.add('ring-missing');
        victoryRingImg.addEventListener('error', useCssRing);
        if (victoryRingImg.complete && victoryRingImg.naturalWidth === 0) useCssRing();
    }

    if (btnPause) {
        btnPause.addEventListener('click', pauseGame);
    }
});
