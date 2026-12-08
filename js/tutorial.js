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
     * Foco de luz y tarjeta (globo) del tutorial. Lo usan el recorrido del menú y la práctica.
     *
     * @param {Element|Element[]} targets  elemento(s) a resaltar: el foco de luz cubre su unión
     * @param {Element} spotlight
     * @param {Element} card
     * @param {object} [o]
     * @param {boolean} [o.scroll]  centrar el primer elemento en la pantalla
     * @param {Element[]} [o.avoid] otros elementos que la tarjeta nunca debe tapar (pieza azul,
     *                              lugar amarillo de "Ayúdame"…)
     *
     * La tarjeta nunca tapa lo resaltado ni lo de "avoid": se prueba debajo, encima, a la derecha
     * y a la izquierda (al lado se angosta hasta 220 px), con un pico que apunta al elemento; luego
     * lo mismo con la versión compacta (al lado, hasta 170 px). Si no hay ningún lado libre
     * (celular de 360 px, tablero grande), se fija compacta arriba o abajo de la pantalla, del lado
     * opuesto al elemento o del que menos tape (nunca las marcas si se puede evitar).
     */
    window.placeTutorialCard = function (targets, spotlight, card, { scroll = false, avoid = [], retried = false } = {}) {
        const visible = (el) => el && el.getClientRects().length > 0;
        const list = (Array.isArray(targets) ? targets : [targets]).filter(visible);
        if (!list.length) return;
        if (scroll) list[0].scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'auto' });

        const PAD = 8, MARGIN = 12, GAP = 16, MIN_SIDE = 220, MIN_SIDE_COMPACT = 170, ARROW_EDGE = 26;
        const vw = window.innerWidth, vh = window.innerHeight;
        const union = (rects) => rects.reduce((u, r) => ({
            top: Math.min(u.top, r.top), left: Math.min(u.left, r.left),
            right: Math.max(u.right, r.right), bottom: Math.max(u.bottom, r.bottom)
        }), { top: Infinity, left: Infinity, right: -Infinity, bottom: -Infinity });
        const grow = (r, n) => ({ top: r.top - n, left: r.left - n, right: r.right + n, bottom: r.bottom + n });

        // Foco de luz sobre la unión de los elementos resaltados.
        const spot = grow(union(list.map(el => el.getBoundingClientRect())), PAD);
        Object.assign(spotlight.style, {
            top: `${spot.top}px`, left: `${spot.left}px`,
            width: `${spot.right - spot.left}px`, height: `${spot.bottom - spot.top}px`
        });

        // Zonas protegidas: el foco de luz y las marcas (con un pequeño margen).
        const marks = avoid.filter(visible).map(el => grow(el.getBoundingClientRect(), 6));
        const protectedZones = [spot, ...marks];
        const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        const clamp = (v, min, max) => Math.min(Math.max(v, min), Math.max(min, max));
        const cx = (spot.left + spot.right) / 2, cy = (spot.top + spot.bottom) / 2;

        card.removeAttribute('data-side');
        let naturalW = 0, minSide = MIN_SIDE;
        const setCompact = (compact) => {
            card.classList.toggle('tutorial-card--compact', compact);
            card.style.width = '';
            naturalW = card.offsetWidth;
            minSide = compact ? MIN_SIDE_COMPACT : MIN_SIDE;
        };

        function tryPlace(side) {
            let w = naturalW;
            if (side === 'right' || side === 'left') {
                const space = side === 'right' ? vw - spot.right - GAP - MARGIN : spot.left - GAP - MARGIN;
                if (space < minSide) return null;
                w = Math.min(naturalW, space);
            }
            card.style.width = `${w}px`;
            const h = card.offsetHeight;
            let left, top;
            if (side === 'bottom') { top = spot.bottom + GAP; left = clamp(cx - w / 2, MARGIN, vw - w - MARGIN); }
            if (side === 'top') { top = spot.top - GAP - h; left = clamp(cx - w / 2, MARGIN, vw - w - MARGIN); }
            if (side === 'right') { left = spot.right + GAP; top = clamp(cy - h / 2, MARGIN, vh - h - MARGIN); }
            if (side === 'left') { left = spot.left - GAP - w; top = clamp(cy - h / 2, MARGIN, vh - h - MARGIN); }
            const rect = { left, top, right: left + w, bottom: top + h };
            const inside = rect.top >= MARGIN && rect.bottom <= vh - MARGIN && rect.left >= MARGIN - 0.5 && rect.right <= vw - MARGIN + 0.5;
            if (!inside || protectedZones.some(z => overlaps(rect, z))) return null;
            return { side, left, top, w, h };
        }

        // 1.º tarjeta normal en un lado libre; 2.º versión compacta (más angosta) en un lado libre.
        let placed = null;
        for (const compact of [false, true]) {
            setCompact(compact);
            for (const side of ['bottom', 'top', 'right', 'left']) {
                placed = tryPlace(side);
                if (placed) break;
            }
            if (placed) break;
        }

        if (!placed) {
            // 3.º sin lado libre: versión compacta fijada arriba o abajo de la pantalla, del lado
            // opuesto al elemento, salvo que el otro lado tape menos (las marcas pesan mucho más).
            const w = Math.min(naturalW, vw - MARGIN * 2);
            card.style.width = `${w}px`;
            const h = card.offsetHeight;
            const left = (vw - w) / 2;
            const area = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
                Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
            const cost = (p) => {
                const r = { left: p.left, top: p.top, right: p.left + w, bottom: p.top + h };
                return area(r, spot) + marks.reduce((s, z) => s + area(r, z) * 100, 0);
            };
            const atTop = { side: 'fixed-top', left, top: MARGIN, w, h };
            const atBottom = { side: 'fixed-bottom', left, top: vh - h - MARGIN, w, h };
            const opposite = cy > vh / 2 ? atTop : atBottom;
            const other = opposite === atTop ? atBottom : atTop;
            placed = cost(other) < cost(opposite) ? other : opposite;

            // Aun así taparía algo y la página se puede desplazar (pantalla muy baja): se desplaza
            // para dejar el elemento arriba y se vuelve a calcular una sola vez (la tarjeta va debajo).
            if (cost(placed) > 0 && !retried) {
                const before = window.scrollY;
                window.scrollBy(0, spot.top - MARGIN);
                if (window.scrollY !== before) {
                    return window.placeTutorialCard(targets, spotlight, card, { avoid, retried: true });
                }
            }
        }

        card.style.width = `${placed.w}px`;
        card.style.left = `${placed.left}px`;
        card.style.top = `${placed.top}px`;
        card.setAttribute('data-side', placed.side);
        // Pico hacia el centro del elemento (en la versión fija no hay pico).
        if (placed.side === 'bottom' || placed.side === 'top') {
            card.style.setProperty('--arrow-x', `${clamp(cx - placed.left, ARROW_EDGE, placed.w - ARROW_EDGE)}px`);
        } else if (placed.side === 'left' || placed.side === 'right') {
            card.style.setProperty('--arrow-y', `${clamp(cy - placed.top, ARROW_EDGE, placed.h - ARROW_EDGE)}px`);
        }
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
            window.addEventListener('orientationchange', () => setTimeout(() => position(), 200));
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
