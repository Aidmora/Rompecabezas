document.addEventListener('DOMContentLoaded', () => {

    loadUserPreferences();

    const btnPlay = document.getElementById('btn-play');
    const btnSettings = document.getElementById('btn-settings');
    const btnInstructions = document.getElementById('btn-instructions');
    const btnExit = document.getElementById('btn-exit');

    const menuButtons = [btnPlay, btnSettings, btnInstructions, btnExit].filter(btn => btn !== null);
    setupArrowNavigation(menuButtons);

    // --- Asistente del menú: globo, voz y anuncios con el módulo común js/voz.js ---

    const GREETING = '¡Hola, héroe! Elige qué quieres hacer.';
    const Voz = window.Voz;

    // Ajuste de Ajustes "Mostrar el tutorial al iniciar": activado salvo que se haya elegido "No".
    function tutorialSettingOn() {
        try {
            const config = JSON.parse(localStorage.getItem('puzzleConfig') || '{}');
            return config.tutorial !== 'off';
        } catch (err) {
            return true;
        }
    }

    // Cada paso del recorrido responde al botón "Siguiente": corta lo anterior. El anuncio largo
    // (con las teclas) lo hace el componente, así que la voz no se anuncia de nuevo (sr: false).
    const speak = (text) => Voz.decir(text, { sr: false, interrumpir: true });

    // --- Recorrido del menú (componente común js/tutorial.js) ---
    // La primera vez que se abre el juego, o con index.html?recorrido=1 desde Instrucciones.
    // El asistente no saluda hasta que el recorrido termina.

    const menuTutorial = window.createTutorial ? window.createTutorial({
        steps: [
            { target: 'btn-play', text: 'Toca aquí para elegir una imagen y armar el rompecabezas.' },
            { target: 'btn-settings', text: 'Aquí eliges dificultad, tamaño, tiempo y tu amigo asistente.' },
            { target: 'btn-instructions', text: 'Aquí aprendes cómo se juega.' },
            { target: 'btn-exit', text: 'Toca aquí cuando quieras terminar.' }
        ],
        storageKey: 'rompecabezas.tutorialMenuVisto',
        queryParam: 'recorrido',
        // Ajuste "Mostrar el tutorial al iniciar" activado (por defecto): una vez por sesión
        // del navegador, no cada vez que se vuelve al menú. Desactivado: solo la primera vez.
        repeatOnStart: tutorialSettingOn,
        sessionKey: 'rompecabezas.tutorialMenuSesion',
        inertSelector: 'body > .skip-link, body > .user-info-panel, body > header, body > main, body > aside',
        lastLabel: '¡Listo!',
        lastIcon: 'check',
        speak,
        stopSpeaking: () => Voz.callar(),
        announce: (text) => Voz.anunciar(text),
        extraAnnouncement: (index) => index === 0 ? ' Con teclado, usa las flechas para moverte por el menú.' : '',
        onFinish: () => {
            // El saludo espera a que termine el recorrido: nunca habla encima de él.
            Voz.decir(GREETING, { interrumpir: true });
            if (btnPlay) btnPlay.focus();
        }
    }) : null;

    if (menuTutorial && menuTutorial.shouldShow()) {
        menuTutorial.start();
        // Los botones del menú entran con una animación: al terminar, el resaltado se recoloca.
        menuButtons.forEach(btn => btn.addEventListener('animationend', () => menuTutorial.reposition()));
    } else {
        Voz.decir(GREETING); // si el navegador bloquea la voz, se dice en el primer toque o tecla
    }

    if (btnPlay) {
        btnPlay.addEventListener('click', () => {
            window.location.href = 'revision.html';
        });
    }

    if (btnSettings) {
        btnSettings.addEventListener('click', () => {
            window.location.href = 'ajustes.html';
        });
    }

    if (btnInstructions) {
        btnInstructions.addEventListener('click', () => {
            window.location.href = 'instrucciones.html';
        });
    }

    if (btnExit) {
        btnExit.addEventListener('click', openExitDialog);
    }

    // --- Diálogo propio para salir (reemplaza al confirm() nativo) ---

    const exitOverlay = document.getElementById('exit-overlay');
    const btnExitConfirm = document.getElementById('btn-exit-confirm');
    const btnExitCancel = document.getElementById('btn-exit-cancel');

    // Mientras el diálogo está abierto, el resto de la página queda inerte.
    function setPageInert(isInert) {
        document.querySelectorAll('body > .skip-link, body > header, body > main, body > aside')
            .forEach(el => { el.inert = isInert; });
    }

    function openExitDialog() {
        if (!exitOverlay) return;
        setPageInert(true);
        exitOverlay.classList.remove('hidden');
        exitOverlay.setAttribute('aria-hidden', 'false');
        btnExitCancel.focus(); // el foco empieza en la opción segura
    }

    function closeExitDialog() {
        if (!exitOverlay || exitOverlay.classList.contains('hidden')) return;
        exitOverlay.classList.add('hidden');
        exitOverlay.setAttribute('aria-hidden', 'true');
        setPageInert(false);
        if (btnExit) btnExit.focus();
    }

    if (exitOverlay && btnExitConfirm && btnExitCancel) {
        btnExitCancel.addEventListener('click', closeExitDialog);
        exitOverlay.addEventListener('click', (e) => { if (e.target === exitOverlay) closeExitDialog(); });
        // Escape cancela y Tab no sale del diálogo.
        exitOverlay.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                closeExitDialog();
            } else if (e.key === 'Tab') {
                const first = btnExitConfirm, last = btnExitCancel;
                if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
                else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
                else if (document.activeElement !== first && document.activeElement !== last) { e.preventDefault(); first.focus(); }
            }
        });
        btnExitConfirm.addEventListener('click', () => {
            window.close();
            document.body.innerHTML = "<h1 style='color:white; text-align:center; margin-top:20%'>¡Hasta la próxima aventura!</h1>";
            document.body.style.backgroundColor = "#333";
        });
    }

    function setupArrowNavigation(buttons) {
        buttons.forEach((btn, index) => {
            btn.addEventListener('keydown', (e) => {
                if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;

                e.preventDefault();
                let newIndex = index;

                if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
                    newIndex = index > 0 ? index - 1 : buttons.length - 1;
                } else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
                    newIndex = index < buttons.length - 1 ? index + 1 : 0;
                }

                buttons[newIndex].focus();
            });
        });
    }
});

// Lecturas del almacenamiento protegidas: si está bloqueado o dañado, el menú funciona igual.
function loadUserPreferences() {
    const userTimeDisplay = document.getElementById('user-time-display');
    const userLevelDisplay = document.getElementById('user-level-display');

    try {
        const savedConfig = localStorage.getItem('puzzleConfig');
        if (savedConfig) {
            const config = JSON.parse(savedConfig);
            if (userTimeDisplay) userTimeDisplay.textContent = getLabel(config.time, 'time');
            if (userLevelDisplay) userLevelDisplay.textContent = getLabel(config.difficulty, 'diff');
        }
    } catch (err) { /* se muestran los valores por defecto */ }
}

function getLabel(key, type) {
    const dict = {
        diff: {
            'easy': 'Fácil',
            'medium': 'Medio',
            'hard': 'Difícil'
        },
        time: {
            'free': 'Libre',
            '3min': '3 Min',
            '5min': '5 Min'
        }
    };
    return (dict[type] && dict[type][key]) ? dict[type][key] : key;
}
