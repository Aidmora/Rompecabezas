/*
 * Voz y globo del asistente (HU-F11 CA2 y CA3, HU-F01): un solo módulo para todas las páginas.
 *
 *  - Voz.decir(texto, opciones) muestra el texto en el globo, lo anuncia al lector de pantalla
 *    y, si el estímulo elegido incluye sonido, lo dice en voz alta. Devuelve una promesa que se
 *    resuelve cuando termina: al acabar la voz (onend) o, si no hay voz, tras un tiempo de lectura
 *    según el número de palabras. Como Chrome a veces no dispara onend, hay un tiempo de respaldo.
 *  - Cola: un mensaje nuevo espera a que termine el anterior, salvo { interrumpir: true }
 *    (respuesta a una acción nueva del niño). Al salir de la página (pagehide) todo se calla.
 *  - Siempre la misma voz en español (es-ES, si no es-MX, si no otra es-*), esperando a que el
 *    navegador cargue las voces (voiceschanged, con límite de tiempo).
 *  - Si el navegador bloquea la voz porque aún no hubo interacción, el mensaje se guarda y se dice
 *    en el primer toque, clic o tecla del usuario en esa página.
 *  - Cada globo lleva un botón "Escuchar" (altavoz + texto, ≥ 44 × 44 px) que repite su último mensaje.
 *
 * Globos: #mascot-text y cualquier elemento con data-voz-globo. Si el globo tiene data-voz-inicio,
 * su texto se dice al cargar la página. Lector de pantalla: una sola región aria-live
 * (#screen-reader-announcer; se crea si la página no la tiene). El globo en sí no es aria-live,
 * así el texto se anuncia una sola vez.
 */
(function () {
    const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
    const RATE = 0.9;
    const VOICES_TIMEOUT_MS = 1500;
    const PREFERRED_LANGS = ['es-ES', 'es-MX'];

    // --- Configuración guardada (estímulo) ---
    function audioEnabled() {
        try {
            const config = JSON.parse(localStorage.getItem('puzzleConfig') || '{}');
            return config.stimuli === 'sound' || config.stimuli === 'mixed';
        } catch (err) {
            return false;
        }
    }

    const words = (text) => String(text).trim().split(/\s+/).filter(Boolean).length;
    // Tiempo para leer el globo sin voz (niños: ~400 ms por palabra, mínimo 1.2 s).
    const readingTime = (text) => Math.max(1200, 600 + words(text) * 400);
    // Duración estimada de la voz, para el respaldo si onend no llega (Chrome).
    const speechTimeout = (text) => 1200 + words(text) * 450 / RATE;
    const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

    // --- Voces: esperar a que carguen y elegir siempre la misma ---
    let voicePromise = null;
    function chooseVoice(voices) {
        const spanish = voices.filter(v => /^es([-_]|$)/i.test(v.lang));
        const byLang = (lang) => spanish.filter(v => v.lang.replace('_', '-').toLowerCase() === lang.toLowerCase());
        for (const lang of PREFERRED_LANGS) {
            const list = byLang(lang);
            // Primero las voces locales (responden sin demora de red), por nombre para que sea estable.
            const sorted = list.sort((a, b) => (b.localService - a.localService) || a.name.localeCompare(b.name));
            if (sorted.length) return sorted[0];
        }
        return spanish.sort((a, b) => (b.localService - a.localService) || a.name.localeCompare(b.name))[0] || null;
    }
    function getVoice() {
        if (!synth) return Promise.resolve(null);
        if (!voicePromise) {
            voicePromise = new Promise(resolve => {
                const now = synth.getVoices();
                if (now.length) { resolve(chooseVoice(now)); return; }
                const done = () => { synth.removeEventListener('voiceschanged', onChange); resolve(chooseVoice(synth.getVoices())); };
                const onChange = () => { if (synth.getVoices().length) done(); };
                synth.addEventListener('voiceschanged', onChange);
                setTimeout(done, VOICES_TIMEOUT_MS);
            });
        }
        return voicePromise;
    }
    getVoice(); // empieza a cargar las voces apenas se abre la página

    // --- Región única para el lector de pantalla ---
    function announcerEl() {
        let el = document.getElementById('screen-reader-announcer');
        if (!el && document.body) {
            el = document.createElement('div');
            el.id = 'screen-reader-announcer';
            el.className = 'sr-only';
            el.setAttribute('role', 'status');
            el.setAttribute('aria-live', 'polite');
            el.setAttribute('aria-atomic', 'true');
            document.body.appendChild(el);
        }
        return el;
    }
    function announce(text) {
        const el = announcerEl();
        if (!el || !text) return;
        el.textContent = '';
        setTimeout(() => { el.textContent = text; }, 100);
    }

    // --- Globo: icono opcional + texto + botón "Escuchar" ---
    function defaultBubble() { return document.getElementById('mascot-text'); }
    function prepareBubble(bubble) {
        if (!bubble || bubble.dataset.vozListo) return bubble;
        const initial = bubble.textContent.trim();
        bubble.removeAttribute('role');
        bubble.removeAttribute('aria-live');
        bubble.removeAttribute('aria-label');
        const icon = document.createElement('span');
        icon.className = 'bubble-icon-slot';
        const text = document.createElement('span');
        text.className = 'bubble-text';
        text.textContent = initial;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'btn-escuchar';
        button.innerHTML = (window.iconSVG ? window.iconSVG('volume-2') : '') + ' Escuchar';
        button.addEventListener('click', (e) => {
            e.stopPropagation();
            repeat(bubble);
        });
        bubble.replaceChildren(icon, text, button);
        bubble.dataset.vozListo = '1';
        bubble.dataset.vozUltimo = initial;
        return bubble;
    }
    function show(text, { icon = null, bubble = defaultBubble() } = {}) {
        bubble = prepareBubble(bubble);
        if (!bubble) return;
        bubble.querySelector('.bubble-text').textContent = text;
        const slot = bubble.querySelector('.bubble-icon-slot');
        slot.innerHTML = icon && window.iconSVG ? window.iconSVG(icon, `icon--lg bubble-icon bubble-icon--${icon}`) : '';
        bubble.dataset.vozUltimo = text;
    }

    // --- Cola de mensajes ---
    let queue = [];          // { text, icon, bubble, sr, force, resolve }
    let current = null;      // mensaje que se está diciendo
    let currentUtterance = null; // referencia viva (Chrome descarta enunciados sin referencia)
    let pendingUnlock = null;    // texto bloqueado por falta de interacción
    let cancelledAt = 0;

    function finishItem(item) {
        if (item && !item.finished) { item.finished = true; item.resolve(); }
    }

    function makeUtterance(text, voice) {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = voice ? voice.lang : 'es-ES';
        try { if (voice) utterance.voice = voice; } catch (err) { /* se usa el idioma */ }
        utterance.rate = RATE;
        return utterance;
    }

    // Dice un mensaje. Siempre se resuelve: al terminar la voz, por el respaldo de tiempo o,
    // ante cualquier error, tras el tiempo de lectura (la cola nunca se queda trabada).
    async function speakNow(item) {
        const useVoice = synth && (item.force || audioEnabled());
        if (!useVoice) { await wait(readingTime(item.text)); return; }
        try {
            const voice = await getVoice();
            // Chrome descarta a veces una frase dicha justo después de cancel(): pequeña espera.
            const sinceCancel = Date.now() - cancelledAt;
            if (sinceCancel < 80) await wait(80 - sinceCancel);
            if (item.finished) return;

            await new Promise((resolve) => {
                const utterance = makeUtterance(item.text, voice);
                currentUtterance = utterance;
                let settled = false;
                const settle = () => { if (!settled) { settled = true; clearTimeout(backup); resolve(); } };
                const backup = setTimeout(settle, speechTimeout(item.text)); // onend a veces no llega
                utterance.onend = settle;
                utterance.onerror = async (event) => {
                    if (event && event.error === 'not-allowed') {
                        // Sin interacción todavía: se guarda y se dice en el primer toque o tecla.
                        pendingUnlock = item.text;
                        clearTimeout(backup);
                        await wait(readingTime(item.text));
                    }
                    settle();
                };
                synth.speak(utterance);
            });
        } catch (err) {
            await wait(readingTime(item.text));
        }
    }

    async function pump() {
        if (current || !queue.length) return;
        // Referencia local: si callar() corta este mensaje y empieza otro, al volver de
        // speakNow no se toca el mensaje nuevo.
        const item = queue.shift();
        current = item;
        show(item.text, { icon: item.icon, bubble: item.bubble });
        if (item.sr) announce(item.sr);
        await speakNow(item);
        if (current === item) {
            current = null;
            currentUtterance = null;
        }
        finishItem(item);
        pump();
    }

    // Calla todo: la voz actual y la cola (las promesas pendientes se resuelven).
    function callar() {
        queue.forEach(finishItem);
        queue = [];
        if (current) finishItem(current);
        current = null;
        currentUtterance = null;
        if (synth) { synth.cancel(); cancelledAt = Date.now(); }
    }

    /**
     * @param {string} text  mensaje (12 palabras o menos)
     * @param {object} [o]
     * @param {string} [o.icon]        ícono del globo ('move', 'rotate-cw', 'check'…)
     * @param {boolean} [o.interrumpir] respuesta a una acción nueva: corta lo anterior y la cola
     * @param {string|boolean} [o.sr]  texto para el lector de pantalla (true = el mismo; false = nada)
     * @param {Element} [o.bubble]     globo donde mostrarlo (por defecto #mascot-text)
     * @param {boolean} [o.forzarVoz]  hablar aunque el estímulo sea solo visual (botón "Escuchar")
     * @returns {Promise<void>} se resuelve cuando termina la voz (o el tiempo de lectura)
     */
    function decir(text, o = {}) {
        if (o.interrumpir) callar();
        return new Promise(resolve => {
            queue.push({
                text,
                icon: o.icon || null,
                bubble: o.bubble || defaultBubble(),
                sr: o.sr === undefined || o.sr === true ? text : (o.sr || null),
                force: !!o.forzarVoz,
                resolve,
                finished: false
            });
            pump();
        });
    }

    // "Escuchar": repite el último mensaje de ese globo (con voz aunque el estímulo sea visual).
    function repeat(bubble) {
        const text = bubble.dataset.vozUltimo || bubble.querySelector('.bubble-text')?.textContent || '';
        if (!text) return;
        const iconUse = bubble.querySelector('.bubble-icon-slot use');
        const icon = iconUse ? iconUse.getAttribute('href').replace('#i-', '') : null;
        decir(text, { interrumpir: true, icon, bubble, forzarVoz: true });
    }

    // Primer toque, clic o tecla: si la voz estaba bloqueada, se dice el mensaje guardado.
    function unlock() {
        if (!pendingUnlock) return;
        const text = pendingUnlock;
        pendingUnlock = null;
        if (synth && audioEnabled()) {
            getVoice().then(voice => {
                try {
                    const u = makeUtterance(text, voice);
                    currentUtterance = currentUtterance || u;
                    synth.speak(u);
                } catch (err) { /* sin voz disponible */ }
            });
        }
    }
    ['pointerdown', 'keydown'].forEach(type => window.addEventListener(type, unlock, { capture: true }));

    // Al salir de la página, nada pasa a la siguiente.
    window.addEventListener('pagehide', callar);

    // Globos de la página y mensaje de bienvenida (data-voz-inicio).
    function init() {
        const bubbles = [defaultBubble(), ...document.querySelectorAll('[data-voz-globo]')].filter(Boolean);
        bubbles.forEach(prepareBubble);
        const welcome = bubbles.find(b => b.hasAttribute('data-voz-inicio'));
        if (welcome) decir(welcome.dataset.vozUltimo, { bubble: welcome });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();

    window.Voz = {
        decir, callar, mostrar: show, anunciar: announce,
        activa: audioEnabled, tiempoLectura: readingTime,
        vozElegida: getVoice   // promesa con la voz española que se usa siempre
    };
})();
