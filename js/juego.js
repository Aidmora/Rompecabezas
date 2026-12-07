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

    initGame();
    loadSavedAvatar(); 

    // Lectura y escritura del almacenamiento local siempre protegidas: si el navegador lo
    // bloquea (modo privado, permisos), el juego sigue con los valores por defecto.
    function storageGet(key) {
        try { return localStorage.getItem(key); } catch (err) { return null; }
    }
    function storageSet(key, value) {
        try { localStorage.setItem(key, value); } catch (err) { /* sin almacenamiento: no se recuerda */ }
    }

    function initGame() {
        try {
            const savedConfig = storageGet('puzzleConfig');
            if (savedConfig) config = { ...config, ...JSON.parse(savedConfig) };
        } catch (err) { /* configuración dañada: se juega con la de por defecto */ }

        imageSrc = storageGet('selectedPuzzleImage') || 'assets/images/perro.jpg';

        setupReferenceImage();

        requestAnimationFrame(() => {
            setupBoardDimensions();
            generatePuzzle();
            setupBoardDimensions(); // otra vez, ya con las casillas creadas (cuenta su borde)
            // La partida (cronómetro, ayuda a los 20 s) empieza cuando termina el tutorial;
            // si el niño ya lo vio, empieza de inmediato (HU-F01).
            if (shouldShowTutorial()) startTutorial({ firstTime: true });
            else startGame();
        });

        window.addEventListener('resize', () => {
            setupBoardDimensions();
            positionTutorial();
        });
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
    if (btnTimeoutRetry) btnTimeoutRetry.addEventListener('click', () => location.reload());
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
        speakAssistant('Así debe quedar.');
        announceToScreenReader('Imagen de referencia abierta. Así debe quedar el rompecabezas. Presiona Escape para cerrar.');
    }

    function closeReference(restoreFocus = true) {
        const overlay = document.getElementById('reference-overlay');
        if (!overlay || !isReferenceOpen()) return;
        hideOverlay(overlay);
        const btnReference = document.getElementById('btn-reference');
        if (restoreFocus && btnReference) btnReference.focus();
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
            boardInstruction.textContent = hasRotation
                ? 'Arrastra o toca una pieza. Si está girada, usa Girar'
                : 'Arrastra una pieza, o tócala y luego toca su lugar';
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
        assistantSay(config.difficulty === 'hard'
            ? 'Arrastra las piezas. Si una está girada, tócala y usa Girar.'
            : 'Arrastra cada pieza a su lugar, o tócala y toca su lugar.');
        announceToScreenReader(`${levelLabel()}. ${keyboardHelpText()}`);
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

        piece.setAttribute('aria-label', `${positionText}${stateText}${actionText}`);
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
        const rotateHelp = rot === 0 ? '' : ' Presiona R o el botón Girar para girarla.';
        giveFeedback(rot === 0 ? '¡Bien! Ahora toca dónde va.' : 'Toca dónde va, o usa Girar.',
            `Pieza ${pieceNumberOf(piece)} seleccionada${rotatedText}. ` +
            `Muévete con las flechas y presiona Enter en otra casilla para moverla.${rotateHelp} Escape cancela.`);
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

        moves++;
        updateStatsWithoutAnnounce();

        // Validación inmediata: girar nunca muestra equis, solo confirma el acierto.
        const result = validatePiece(piece, false);
        if (result === 'correct') {
            playSound('success');
            giveFeedback('¡Muy bien! Esa pieza está en su lugar.');
            if (selectedPiece === piece) setSelection(null);
            noteProgress();
            checkCompletion();
        } else {
            const rotationText = currentRot === 0 ? 'ya está derecha' : `girada ${currentRot} grados`;
            announceToScreenReader(`Pieza ${pieceNumberOf(piece)} girada, ${rotationText}.`);
            updateRotateButton(); // se oculta si la pieza quedó derecha
        }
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
    function giveFeedback(childMessage, srMessage = childMessage) {
        assistantSay(childMessage);
        announceToScreenReader(srMessage);
    }

    // El asistente habla al niño: actualiza la burbuja y, si hay estímulo auditivo, lo dice en voz alta.
    function assistantSay(message) {
        updateMascotMessage(message);
        speakAssistant(message);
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
        if (gameEnded) return;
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

        moves++;
        updateStatsWithoutAnnounce();
        clearHint(); // el tablero cambió: el resaltado de "Ayúdame" ya no aplica

        if (other) validatePiece(other, false);
        const result = validatePiece(piece, true);

        if (result === 'correct') {
            playSound('success');
            giveFeedback('¡Muy bien! Esa pieza está en su lugar.');
        } else if (result === 'rotate') {
            giveFeedback('¡Casi! Tócala y usa el botón Girar.',
                '¡Casi! La pieza está en su lugar pero girada. Presiona R para girarla.');
        } else {
            // Error amable (HU-F08 CA2): sonido suave y frase positiva, sin "no".
            playSound('error');
            giveFeedback('¡Buen intento! Prueba en otro lugar.',
                'Esa casilla no es la suya. ¡Buen intento! Prueba en otro lugar.');
        }

        noteProgress(); // el intercambio también pudo dejar bien colocada la otra pieza
        checkCompletion();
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
        piece.setPointerCapture(e.pointerId);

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

    // Voz del asistente (Web Speech API): solo frases dirigidas al niño.
    // Lo que va a announceToScreenReader nunca pasa por aquí.
    function speakAssistant(message, onEnd) {
        if (!audioEnabled() || !('speechSynthesis' in window)) return false;
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(message);
        utterance.lang = 'es-ES';
        utterance.rate = 0.9;
        utterance.pitch = 1.0;
        if (onEnd) {
            utterance.onend = onEnd;
            utterance.onerror = onEnd;
        }
        window.speechSynthesis.speak(utterance);
        return true;
    }

    function stopAssistantVoice() {
        if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    }

    // --- Tutorial guiado (HU-F01, HU-F09 CA3) ---
    // Aparece la primera vez que se entra al juego (o con juego.html?tutorial=1 desde la pantalla
    // de Instrucciones) y se repite desde "Instrucciones" en el menú lateral.
    // Cada paso resalta un elemento real: un "foco" transparente con una sombra enorme oscurece
    // el resto. El resaltado es solo visual, así que se ve bien aunque el fondo esté inerte.

    const TUTORIAL_KEY = 'rompecabezas.tutorialVisto';
    const TUTORIAL_STEPS = [
        { target: 'game-workspace', text: 'Arrastra o toca las piezas para armar la figura.' },
        { target: 'btn-reference', text: 'Toca aquí para ver la figura completa.' },
        { target: 'btn-help', text: '¿Te trabaste? Toca aquí y te ayudo.' },
        { target: 'btn-menu-toggle', text: 'Aquí puedes pausar, ver instrucciones o salir.' }
    ];
    const tutorialOverlay = document.getElementById('tutorial-overlay');
    const tutorialSpotlight = document.getElementById('tutorial-spotlight');
    const tutorialCard = document.getElementById('tutorial-card');
    const btnTutorialNext = document.getElementById('btn-tutorial-next');
    const btnTutorialSkip = document.getElementById('btn-tutorial-skip');
    const btnInstructionsMenu = document.getElementById('btn-instructions-menu');
    let tutorial = null; // { step, firstTime, timerWasRunning } mientras está abierto

    function shouldShowTutorial() {
        const params = new URLSearchParams(window.location.search);
        if (params.get('tutorial') === '1') {
            // Se quita el parámetro: "Jugar de nuevo" (recargar) no lo repite.
            params.delete('tutorial');
            const query = params.toString();
            history.replaceState(null, '', window.location.pathname + (query ? `?${query}` : ''));
            return true;
        }
        return storageGet(TUTORIAL_KEY) !== '1';
    }

    function startTutorial({ firstTime }) {
        if (!tutorialOverlay || tutorial) {
            if (firstTime) startGame(); // sin tutorial disponible, la partida empieza igual
            return;
        }
        // Repetirlo a mitad de partida congela el tiempo, como la pausa.
        const timerWasRunning = lastTick !== null;
        stopTimer();
        clearTimeout(idleTimer);
        if (pointerState) endPointerInteraction();
        setSelection(null);
        clearHint();
        closeReference(false);
        if (!sideMenuOverlay.classList.contains('hidden')) closeSideMenu();

        tutorial = { step: 0, firstTime, timerWasRunning };
        showOverlay(tutorialOverlay, btnTutorialNext);
        showTutorialStep();
    }

    function showTutorialStep() {
        const { text } = TUTORIAL_STEPS[tutorial.step];
        const number = tutorial.step + 1;
        const isLast = number === TUTORIAL_STEPS.length;

        document.getElementById('tutorial-step').textContent = `Paso ${number} de ${TUTORIAL_STEPS.length}`;
        document.getElementById('tutorial-text').textContent = text;
        btnTutorialNext.querySelector('.tutorial-next-icon use').setAttribute('href', isLast ? '#i-play' : '#i-arrow-right');
        btnTutorialNext.querySelector('.tutorial-next-label').textContent = isLast ? '¡A jugar!' : 'Siguiente';

        positionTutorial({ scroll: true });
        updateMascotMessage(text);
        speakAssistant(text); // solo si el estímulo elegido incluye sonido
        // El lector de pantalla oye el paso; en el primero, además, cómo se juega con teclado.
        announceToScreenReader(`Tutorial, paso ${number} de ${TUTORIAL_STEPS.length}. ${text}` +
            (number === 1 ? ` Con teclado: ${keyboardHelpText()}` : '') +
            (isLast ? ' Presiona ¡A jugar! para empezar.' : ' Presiona Siguiente para continuar o Saltar para empezar.'));
        btnTutorialNext.focus();
    }

    // Coloca el foco de luz sobre el elemento del paso y la tarjeta donde haya más espacio
    // (debajo o encima del elemento). Se recalcula al cambiar el tamaño de la ventana y al hacer scroll.
    function positionTutorial({ scroll = false } = {}) {
        if (!tutorial) return;
        const target = document.getElementById(TUTORIAL_STEPS[tutorial.step].target);
        if (!target) return;
        if (scroll) target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'auto' });

        const pad = 8;
        const r = target.getBoundingClientRect();
        Object.assign(tutorialSpotlight.style, {
            top: `${r.top - pad}px`, left: `${r.left - pad}px`,
            width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px`
        });

        const margin = 12;
        const MIN_SIDE_CARD = 220; // ancho mínimo de la tarjeta si va al lado del elemento
        tutorialCard.style.width = '';
        let cardW = tutorialCard.offsetWidth;
        let cardH = tutorialCard.offsetHeight;
        const spaceBelow = window.innerHeight - (r.bottom + pad);
        const spaceAbove = r.top - pad;
        const spaceRight = window.innerWidth - (r.right + pad);
        const spaceLeft = r.left - pad;
        // Al lado: la tarjeta se angosta para caber en el hueco (y se vuelve a medir su alto).
        const placeBeside = (space) => {
            cardW = Math.min(cardW, space - margin * 2);
            tutorialCard.style.width = `${cardW}px`;
            cardH = tutorialCard.offsetHeight;
            return r.top + r.height / 2 - cardH / 2;
        };
        let top, left = r.left + r.width / 2 - cardW / 2;
        if (spaceBelow >= cardH + margin * 2) top = r.bottom + pad + margin;
        else if (spaceAbove >= cardH + margin * 2) top = r.top - pad - margin - cardH;
        else if (spaceRight >= MIN_SIDE_CARD + margin * 2) { top = placeBeside(spaceRight); left = r.right + pad + margin; }
        else if (spaceLeft >= MIN_SIDE_CARD + margin * 2) { top = placeBeside(spaceLeft); left = r.left - pad - margin - cardW; }
        else top = window.innerHeight - cardH - margin; // no cabe en ningún lado: abajo, encima del elemento
        top = Math.min(Math.max(top, margin), window.innerHeight - cardH - margin);
        left = Math.min(Math.max(left, margin), window.innerWidth - cardW - margin);
        tutorialCard.style.top = `${Math.max(margin, top)}px`;
        tutorialCard.style.left = `${Math.max(margin, left)}px`;
    }

    function nextTutorialStep() {
        if (!tutorial) return;
        if (tutorial.step < TUTORIAL_STEPS.length - 1) {
            tutorial.step++;
            showTutorialStep();
        } else {
            finishTutorial();
        }
    }

    // "¡A jugar!", "Saltar" y Escape cierran igual: se guarda que ya lo vio y empieza
    // (o continúa) la partida.
    function finishTutorial() {
        if (!tutorial) return;
        const { firstTime, timerWasRunning } = tutorial;
        tutorial = null;
        storageSet(TUTORIAL_KEY, '1');
        stopAssistantVoice();
        hideOverlay(tutorialOverlay);
        window.scrollTo({ top: 0, behavior: 'auto' });

        if (firstTime) {
            startGame();
            const firstPiece = boardElement.querySelector('.puzzle-piece[tabindex="0"]');
            if (firstPiece) firstPiece.focus({ preventScroll: true });
        } else {
            focusBack(btnMenuToggle, btnMenuToggle);
            if (!gameEnded) {
                if (timerWasRunning && !isPaused) startTimer();
                restartHelpTimer();
                assistantSay('¡Sigamos jugando!');
            }
        }
    }

    if (tutorialOverlay) {
        trapModalKeys(tutorialOverlay, finishTutorial); // Escape = Saltar
        btnTutorialNext.addEventListener('click', nextTutorialStep);
        btnTutorialSkip.addEventListener('click', finishTutorial);
        window.addEventListener('scroll', () => positionTutorial(), { passive: true });
        // La fuente web cambia el tamaño de los textos al cargar: se recoloca el resaltado.
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => positionTutorial());
    }
    if (btnInstructionsMenu) btnInstructionsMenu.addEventListener('click', () => startTutorial({ firstTime: false }));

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
        if (gameEnded) return;
        idleTimer = setTimeout(suggestHelp, HELP_SUGGESTION_MS);
    }

    function suggestHelp() {
        if (gameEnded || isPaused) return;
        giveFeedback('¿Necesitas ayuda? Toca Ayúdame.',
            '¿Necesitas ayuda? Usa el botón Ayúdame, debajo del tablero.');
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

    function updateMascotMessage(message) {
        if (mascotText) {
            // Solo texto visible: los anuncios van por la única región aria-live (#screen-reader-announcer).
            mascotText.textContent = message;
        }
    }

    function updateStatsWithoutAnnounce() {
        if(moveCountDisplay) {
            moveCountDisplay.textContent = moves;
        }
    }

    // --- "Ayúdame" (HU-F10): muestra una pieza que falta y la casilla donde va ---
    // Validación automática: ya no hay botón "Comprobar"; la partida termina sola (checkCompletion).

    function clearHint() {
        clearTimeout(hintTimeout);
        document.querySelectorAll('.hint-piece').forEach(el => el.classList.remove('hint-piece'));
        document.querySelectorAll('.hint-target').forEach(el => el.classList.remove('hint-target'));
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

        hintsUsed++;
        const targetSlot = slots[parseInt(piece.dataset.correctIndex)];
        const onlyRotate = targetSlot === piece.parentElement;
        piece.classList.add('hint-piece');
        if (!onlyRotate) targetSlot.classList.add('hint-target');
        hintTimeout = setTimeout(clearHint, 4000);

        const pieceNumber = pieceNumberOf(piece);
        if (onlyRotate) {
            giveFeedback('Esta pieza ya está en su casilla. ¡Solo gírala!',
                `Ayuda: la pieza ${pieceNumber} ya está en su casilla; solo falta girarla con R o el botón Girar.`);
        } else {
            giveFeedback('Esta pieza va aquí.',
                `Ayuda: la pieza ${pieceNumber} va en la casilla ${parseInt(targetSlot.dataset.index) + 1}, ` +
                `fila ${Math.floor(targetSlot.dataset.index / config.size) + 1}, ` +
                `columna ${(targetSlot.dataset.index % config.size) + 1}.`);
        }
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
            giveFeedback(`¡Quedan ${secs} segundos! Tú puedes.`);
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
        giveFeedback("¡Lo lograste! ¡Eres un campeón!", victoryMessage);
    }

    function loadSavedAvatar() {
        const savedAvatar = storageGet('savedAvatarSVG');
        const mascotContainer = document.getElementById('global-mascot-container');
        if (savedAvatar && mascotContainer) mascotContainer.innerHTML = savedAvatar;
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
    if (btnReplay) btnReplay.addEventListener('click', () => location.reload());

    // --- Pantalla de felicitación ---
    // Tab no sale del diálogo. Escape la cierra y deja ver el tablero completo;
    // el botón "Ver resultados" la vuelve a abrir (HU-NF04 CA3).
    const btnShowResults = document.getElementById('btn-show-results');
    const mascotHome = document.getElementById('global-mascot-container');
    const mascotVictory = document.getElementById('victory-mascot-container');

    function openVictory() {
        if (!victoryModal) return;
        // La mascota (con el avatar elegido) pasa a la pantalla de felicitación.
        if (mascotHome && mascotVictory) mascotVictory.append(...mascotHome.childNodes);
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
        if (mascotHome && mascotVictory) mascotHome.append(...mascotVictory.childNodes);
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