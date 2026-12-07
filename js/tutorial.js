/*
 * Tutorial guiado reutilizable (HU-F01): lo usan la pantalla de juego y el menú principal.
 *
 * Cada paso resalta un elemento real de la página con un "foco de luz" (un recuadro
 * transparente con una sombra enorme que oscurece el resto). El resaltado es solo visual,
 * así que el elemento se ve bien aunque el fondo esté inerte.
 *
 * Accesibilidad: ventana con role="dialog", foco atrapado, Escape = "Saltar", un anuncio
 * por paso (con la función announce de la página), botones con ícono SVG y texto de al
 * menos 44 × 44 px. Las animaciones (≤ 250 ms) se desactivan con prefers-reduced-motion (CSS).
 *
 * Requiere js/iconos.js (íconos) y los estilos .tutorial-* de css/styles.css.
 *
 * Uso:
 *   const tour = createTutorial({ steps: [{ target: 'id-del-elemento', text: '...' }], ... });
 *   if (tour.shouldShow()) tour.start();
 */
(function () {
    // Almacenamiento siempre protegido (js/almacen.js si está cargado; si no, try/catch propio).
    function storageGet(key) {
        if (window.almacen) return window.almacen.get(key);
        try { return localStorage.getItem(key); } catch (err) { return null; }
    }
    function storageSet(key, value) {
        if (window.almacen) { window.almacen.set(key, value); return; }
        try { localStorage.setItem(key, value); } catch (err) { /* sin almacenamiento: no se recuerda */ }
    }
    function sessionGet(key) {
        if (window.almacen) return window.almacen.session.get(key);
        try { return sessionStorage.getItem(key); } catch (err) { return null; }
    }
    function sessionSet(key, value) {
        if (window.almacen) { window.almacen.session.set(key, value); return; }
        try { sessionStorage.setItem(key, value); } catch (err) { /* sin almacenamiento de sesión */ }
    }
    const icon = (name, extra) => window.iconSVG ? window.iconSVG(name, extra) : '';

    /**
     * Regla de cuándo mostrar un tutorial (la comparten el recorrido del menú y la práctica del juego).
     * Opciones: storageKey, queryParam, repeatOnStart, sessionKey, skipNow (ver createTutorial).
     * markSeen() guarda que ya se vio (localStorage y, si hay sessionKey, sessionStorage).
     */
    window.createTutorialPolicy = function (options) {
        function shouldShow() {
            if (options.queryParam) {
                const params = new URLSearchParams(window.location.search);
                if (params.get(options.queryParam) === '1') {
                    // Se quita el parámetro: recargar la página no lo repite.
                    params.delete(options.queryParam);
                    const query = params.toString();
                    history.replaceState(null, '', window.location.pathname + (query ? '?' + query : ''));
                    return true;
                }
            }
            if (options.skipNow && options.skipNow()) return false;
            // Ajuste activado: se repite. Con sessionKey, una vez por sesión; sin ella, siempre.
            if (options.repeatOnStart && options.repeatOnStart()) {
                return options.sessionKey ? sessionGet(options.sessionKey) !== '1' : true;
            }
            // Ajuste desactivado: solo la primera vez.
            return storageGet(options.storageKey) !== '1';
        }
        function markSeen() {
            storageSet(options.storageKey, '1');
            if (options.sessionKey) sessionSet(options.sessionKey, '1');
        }
        return { shouldShow, markSeen };
    };

    /**
     * Foco de luz sobre target y tarjeta donde haya más espacio: debajo, encima, al lado
     * (angostándose hasta 220 px) o, si nada cabe, abajo. Lo usan el tutorial y la práctica.
     */
    window.placeTutorialCard = function (target, spotlight, card, { scroll = false } = {}) {
        if (scroll) target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'auto' });

        const pad = 8;
        const r = target.getBoundingClientRect();
        Object.assign(spotlight.style, {
            top: `${r.top - pad}px`, left: `${r.left - pad}px`,
            width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px`
        });

        const margin = 12;
        const MIN_SIDE_CARD = 220;
        card.style.width = '';
        let cardW = card.offsetWidth;
        let cardH = card.offsetHeight;
        const spaceBelow = window.innerHeight - (r.bottom + pad);
        const spaceAbove = r.top - pad;
        const spaceRight = window.innerWidth - (r.right + pad);
        const spaceLeft = r.left - pad;
        const placeBeside = (space) => {
            cardW = Math.min(cardW, space - margin * 2);
            card.style.width = `${cardW}px`;
            cardH = card.offsetHeight;
            return r.top + r.height / 2 - cardH / 2;
        };
        let top, left = r.left + r.width / 2 - cardW / 2;
        if (spaceBelow >= cardH + margin * 2) top = r.bottom + pad + margin;
        else if (spaceAbove >= cardH + margin * 2) top = r.top - pad - margin - cardH;
        else if (spaceRight >= MIN_SIDE_CARD + margin * 2) { top = placeBeside(spaceRight); left = r.right + pad + margin; }
        else if (spaceLeft >= MIN_SIDE_CARD + margin * 2) { top = placeBeside(spaceLeft); left = r.left - pad - margin - cardW; }
        else top = window.innerHeight - cardH - margin;
        top = Math.min(Math.max(top, margin), window.innerHeight - cardH - margin);
        left = Math.min(Math.max(left, margin), window.innerWidth - cardW - margin);
        card.style.top = `${Math.max(margin, top)}px`;
        card.style.left = `${Math.max(margin, left)}px`;
    };

    /**
     * @param {object} options
     * @param {{target: string, text: string}[]} options.steps  id del elemento a resaltar y mensaje (≤ 12 palabras)
     * @param {string} options.storageKey      clave de localStorage que recuerda que ya se vio
     * @param {string} [options.queryParam]    parámetro de URL que fuerza a mostrarlo (?param=1)
     * @param {() => boolean} [options.repeatOnStart] true si el ajuste "Mostrar el tutorial al iniciar"
     *                                          está activado: entonces se repite (por sesión o siempre)
     * @param {string} [options.sessionKey]    con repeatOnStart: se muestra una vez por sesión del navegador
     * @param {() => boolean} [options.skipNow] true para no mostrarlo esta vez (por ejemplo, "Jugar de nuevo")
     * @param {string} options.inertSelector   elementos de fondo que quedan inertes mientras está abierto
     * @param {string} [options.lastLabel]     texto del botón del último paso (por defecto "¡Listo!")
     * @param {string} [options.lastIcon]      ícono del botón del último paso (por defecto "check")
     * @param {(text: string) => void} [options.speak]        voz del asistente (la página decide si hay sonido)
     * @param {() => void} [options.stopSpeaking]
     * @param {(text: string) => void} [options.announce]     región aria-live de la página
     * @param {(text: string) => void} [options.onStep]       por ejemplo, poner el texto en la burbuja del asistente
     * @param {(index: number) => string} [options.extraAnnouncement]  texto extra solo para el lector de pantalla
     * @param {(info: {context: any, skipped: boolean}) => void} [options.onFinish]
     */
    window.createTutorial = function (options) {
        const steps = options.steps;
        const lastLabel = options.lastLabel || '¡Listo!';
        const lastIcon = options.lastIcon || 'check';
        let state = null; // { index, context } mientras está abierto
        let overlay, spotlight, card, btnNext, btnSkip, stepLabel, stepText;

        function build() {
            if (overlay) return;
            overlay = document.createElement('div');
            overlay.className = 'tutorial-overlay hidden';
            overlay.setAttribute('aria-hidden', 'true');
            overlay.innerHTML =
                '<div class="tutorial-spotlight" aria-hidden="true"></div>' +
                '<div class="tutorial-card" role="dialog" aria-modal="true" tabindex="-1">' +
                '  <p class="tutorial-step"></p>' +
                '  <p class="tutorial-text"></p>' +
                '  <div class="tutorial-actions">' +
                '    <button type="button" class="dialog-btn dialog-btn-secondary tutorial-skip">' +
                       icon('skip-forward') + ' Saltar</button>' +
                '    <button type="button" class="dialog-btn dialog-btn-blue dialog-btn-main tutorial-next">' +
                       icon('arrow-right', 'icon--lg tutorial-next-icon') + ' <span class="tutorial-next-label">Siguiente</span></button>' +
                '  </div>' +
                '</div>';
            document.body.appendChild(overlay);

            spotlight = overlay.querySelector('.tutorial-spotlight');
            card = overlay.querySelector('.tutorial-card');
            stepLabel = overlay.querySelector('.tutorial-step');
            stepText = overlay.querySelector('.tutorial-text');
            btnNext = overlay.querySelector('.tutorial-next');
            btnSkip = overlay.querySelector('.tutorial-skip');
            // Ids únicos por instancia para aria-labelledby / aria-describedby
            const uid = 'tut-' + Math.random().toString(36).slice(2, 8);
            stepLabel.id = uid + '-step';
            stepText.id = uid + '-text';
            card.setAttribute('aria-labelledby', stepLabel.id);
            card.setAttribute('aria-describedby', stepText.id);

            btnNext.addEventListener('click', next);
            btnSkip.addEventListener('click', () => finish(true));
            overlay.addEventListener('keydown', onKeydown);
            window.addEventListener('resize', () => position());
            window.addEventListener('scroll', () => position(), { passive: true });
            // La fuente web cambia el tamaño de los textos al cargar: se recoloca el resaltado.
            if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => position());
        }

        // Escape = Saltar; Tab no sale de la ventana.
        function onKeydown(e) {
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                finish(true);
            } else if (e.key === 'Tab') {
                const focusables = [btnSkip, btnNext];
                const i = focusables.indexOf(document.activeElement);
                e.preventDefault();
                const nextIndex = i === -1 ? 0 : (i + (e.shiftKey ? -1 : 1) + focusables.length) % focusables.length;
                focusables[nextIndex].focus();
            }
        }

        function setInert(value) {
            document.querySelectorAll(options.inertSelector).forEach(el => { el.inert = value; });
        }

        const policy = window.createTutorialPolicy(options);
        const shouldShow = policy.shouldShow;

        function start(context) {
            build();
            if (state) return false;
            state = { index: 0, context };
            setInert(true);
            overlay.classList.remove('hidden');
            overlay.setAttribute('aria-hidden', 'false');
            showStep();
            return true;
        }

        function showStep() {
            const { text } = steps[state.index];
            const number = state.index + 1;
            const total = steps.length;
            const isLast = number === total;

            stepLabel.textContent = `Paso ${number} de ${total}`;
            stepText.textContent = text;
            btnNext.querySelector('.tutorial-next-icon use')?.setAttribute('href', '#i-' + (isLast ? lastIcon : 'arrow-right'));
            btnNext.querySelector('.tutorial-next-label').textContent = isLast ? lastLabel : 'Siguiente';

            position({ scroll: true });
            if (options.onStep) options.onStep(text);
            if (options.speak) options.speak(text);
            if (options.announce) {
                const extra = options.extraAnnouncement ? options.extraAnnouncement(state.index) : '';
                options.announce(`Tutorial, paso ${number} de ${total}. ${text}${extra}` +
                    (isLast ? ` Presiona ${lastLabel} para terminar.` : ' Presiona Siguiente para continuar o Saltar para terminar.'));
            }
            btnNext.focus();
        }

        // Foco de luz sobre el elemento del paso; la tarjeta va donde haya más espacio:
        // debajo, encima, al lado (angostándose hasta 220 px) o, si nada cabe, abajo.
        function position({ scroll = false } = {}) {
            if (!state) return;
            const target = document.getElementById(steps[state.index].target);
            if (target) window.placeTutorialCard(target, spotlight, card, { scroll });
        }

        function next() {
            if (!state) return;
            if (state.index < steps.length - 1) {
                state.index++;
                showStep();
            } else {
                finish(false);
            }
        }

        // "¡Listo!" / "¡A jugar!", "Saltar" y Escape cierran igual y guardan que ya se vio.
        function finish(skipped) {
            if (!state) return;
            const { context } = state;
            state = null;
            policy.markSeen();
            if (options.stopSpeaking) options.stopSpeaking();
            overlay.classList.add('hidden');
            overlay.setAttribute('aria-hidden', 'true');
            setInert(false);
            window.scrollTo({ top: 0, behavior: 'auto' });
            if (options.onFinish) options.onFinish({ context, skipped });
        }

        return {
            shouldShow,
            start,
            isOpen: () => !!state,
            reposition: () => position()
        };
    };
})();
