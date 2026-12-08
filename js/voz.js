/*
 * Voz y globo del asistente (HU-F11 CA2 y CA3, HU-F01): un solo módulo para todas las páginas.
 *
 *  - Voz.decir(texto, opciones) muestra el texto en el globo, lo anuncia al lector de pantalla
 *    y, si el estímulo elegido incluye sonido, lo dice en voz alta. Devuelve una promesa que se
 *    resuelve cuando termina: al acabar la voz (onend) o, si no hay voz, tras un tiempo de lectura
 *    según el número de palabras. Como Chrome a veces no dispara onend, hay un tiempo de respaldo.
 *  - Cola: un mensaje nuevo espera a que termine el anterior, salvo { interrumpir: true }
 *    (respuesta a una acción nueva del niño). Al salir de la página (pagehide) todo se calla.
 *  - La mejor voz en español del navegador (ver voiceRank: Microsoft Natural, Google, Paulina/Mónica,
 *    otras es-MX/es-US/es-ES), guardada para usar siempre la misma; sin voz en español no se habla.
 *    Velocidad y tono según el avatar se definen arriba (RATE, AVATAR_PITCH). La consola muestra la
 *    voz elegida ([Voz]).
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
    const VOICES_TIMEOUT_MS = 1500;
    const VOICE_KEY = 'rompecabezas.voz'; // nombre de la voz elegida (no es un dato personal)

    // --- Ajustes de la voz: un solo lugar ---
    // Velocidad algo más lenta que la normal, clara para niños (0.9–0.95).
    const RATE = 0.92;
    // Tono según el avatar elegido en Personalizar, con valores moderados (0.9–1.2).
    const AVATAR_PITCH = {
        'hero': 0.92,      // Héroe clásico: un poco más grave
        'robot': 0.95,     // Robot: tranquilo y parejo
        'pet': 1.15,       // Animal (perrito): un poco más alegre
        'hero-alt': 1.05   // Explorador: animado
    };
    const DEFAULT_PITCH = 1.0;

    function currentPitch() {
        let id = null;
        try { id = window.Avatar ? window.Avatar.getSaved().id : localStorage.getItem('savedAvatarId'); } catch (err) { /* sin almacenamiento */ }
        return AVATAR_PITCH[id] || DEFAULT_PITCH;
    }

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
    // Duración estimada de la voz, para el respaldo si onend no llega (Chrome). Holgada: las voces
    // en línea tardan ~0.6 s en empezar y hablan más despacio que las locales.
    const speechTimeout = (text) => 2000 + words(text) * 550 / RATE;
    const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

    // --- Voces: la mejor en español, siempre la misma ---
    // Orden de preferencia (menor = mejor). Solo voces que ofrece el propio navegador (Web Speech
    // API): sin servicios propios ni claves de API. Las "Natural" de Edge y las de Google en Chrome
    // las sintetiza el navegador en línea; si fallan (sin internet) se pasa a la siguiente.
    const langOf = (v) => String(v.lang || '').replace('_', '-').toLowerCase();
    const isSpanish = (v) => /^es(-|$)/.test(langOf(v));
    function voiceRank(v) {
        const name = String(v.name || '');
        const lang = langOf(v);
        const langOrder = { 'es-mx': 0, 'es-us': 1, 'es-es': 2 }[lang] ?? 3;
        // 1. Microsoft "Natural" / "Online (Natural)" (Edge): primero es-MX, luego otros españoles.
        if (/microsoft/i.test(name) && /natural/i.test(name)) return langOrder; // es-MX, es-US, es-ES, otras
        // 2. Google español, luego Google español de Estados Unidos (Chrome).
        if (/^google español$/i.test(name.trim())) return 10;
        if (/google/i.test(name)) return 11;
        // 3. Paulina, luego Mónica (Safari en Mac, iPad y iPhone).
        if (/paulina/i.test(name)) return 20;
        if (/m[oó]nica/i.test(name)) return 21;
        // 4. Cualquier otra voz es-MX, es-US o es-ES; al final, otras variantes del español.
        return 30 + langOrder;
    }
    function rankVoices(voices, exclude = []) {
        return voices
            .filter(v => isSpanish(v) && !exclude.includes(v.name))
            .sort((a, b) => (voiceRank(a) - voiceRank(b)) || (b.localService - a.localService) || a.name.localeCompare(b.name));
    }

    function storedVoiceName() {
        try { return localStorage.getItem(VOICE_KEY); } catch (err) { return null; }
    }
    function storeVoiceName(name) {
        try { if (name) localStorage.setItem(VOICE_KEY, name); else localStorage.removeItem(VOICE_KEY); } catch (err) { /* sin almacenamiento */ }
    }

    // Usa la voz guardada si sigue disponible y es tan buena como la mejor de ahora; si no, elige y guarda.
    function chooseVoice(voices, exclude = []) {
        const ranked = rankVoices(voices, exclude);
        if (!ranked.length) return null;
        const best = ranked[0];
        const stored = ranked.find(v => v.name === storedVoiceName());
        const voice = stored && voiceRank(stored) <= voiceRank(best) ? stored : best;
        storeVoiceName(voice.name);
        return voice;
    }

    function browserName() {
        const ua = navigator.userAgent;
        if (/Edg\//.test(ua)) return 'Edge';
        if (/OPR\//.test(ua)) return 'Opera';
        if (/Firefox\//.test(ua)) return 'Firefox';
        if (/Chrome\//.test(ua)) return 'Chrome';
        if (/Safari\//.test(ua)) return 'Safari';
        return 'otro navegador';
    }
    // Para probar: la consola muestra qué voz se eligió en este navegador.
    function logVoice(voice, voices, reason = '') {
        const spanish = rankVoices(voices).map(v => `${v.name} (${v.lang}${v.localService ? ', local' : ', en línea'})`);
        if (voice) {
            console.info(`[Voz] ${browserName()}: voz elegida "${voice.name}" (${voice.lang}, ${voice.localService ? 'local' : 'en línea'})` +
                ` · velocidad ${RATE} · tono ${currentPitch()}${reason ? ' · ' + reason : ''}`);
        } else {
            console.info(`[Voz] ${browserName()}: no hay voces en español; el asistente no habla, solo muestra el texto.`);
        }
        if (spanish.length) console.info('[Voz] Voces en español disponibles, de mejor a peor:\n  ' + spanish.join('\n  '));
    }

    let voicePromise = null;
    let failedVoices = []; // voces que fallaron en esta página (p. ej. voz en línea sin internet)
    function getVoice() {
        if (!synth) return Promise.resolve(null);
        if (!voicePromise) {
            voicePromise = new Promise(resolve => {
                let settled = false;
                const done = () => {
                    if (settled) return;
                    settled = true;
                    synth.removeEventListener('voiceschanged', onChange);
                    const voices = synth.getVoices();
                    const voice = chooseVoice(voices);
                    logVoice(voice, voices);
                    resolve(voice);
                };
                const onChange = () => { if (synth.getVoices().length) done(); };
                if (synth.getVoices().length) { done(); return; }
                synth.addEventListener('voiceschanged', onChange);
                setTimeout(done, VOICES_TIMEOUT_MS);
            });
        }
        return voicePromise;
    }
    // Una voz falló (red, voz no disponible): se pasa a la siguiente de la lista para esta página.
    function dropVoice(voice, error) {
        if (!voice || failedVoices.includes(voice.name)) return;
        failedVoices.push(voice.name);
        const voices = synth.getVoices();
        // Sin red fallan todas las voces en línea: se pasa directo a una voz local.
        if (error === 'network') voices.filter(v => !v.localService).forEach(v => failedVoices.push(v.name));
        const next = rankVoices(voices, failedVoices)[0] || null;
        voicePromise = Promise.resolve(next);
        logVoice(next, voices, `"${voice.name}" falló (${error}); se usa la siguiente`);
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

    // Siempre con voz española elegida: sin ella no se habla (el globo sigue mostrando el texto).
    function makeUtterance(text, voice) {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = voice.lang;
        try { utterance.voice = voice; } catch (err) { /* se usa el idioma de esa voz */ }
        utterance.rate = RATE;
        utterance.pitch = currentPitch();
        return utterance;
    }

    // Errores de la voz en sí (no del momento): conviene probar con la siguiente voz.
    const VOICE_ERRORS = ['network', 'synthesis-unavailable', 'synthesis-failed', 'voice-unavailable', 'language-unavailable'];

    // Una frase con una voz. Devuelve 'ok', 'blocked' (sin interacción todavía) o 'voice-error'.
    function speakOnce(item, voice) {
        return new Promise((resolve) => {
            const utterance = makeUtterance(item.text, voice);
            currentUtterance = utterance;
            let settled = false;
            const settle = (result) => { if (!settled) { settled = true; clearTimeout(backup); resolve(result); } };
            const backup = setTimeout(() => settle('ok'), speechTimeout(item.text)); // onend a veces no llega
            utterance.onend = () => settle('ok');
            utterance.onerror = (event) => {
                const error = event && event.error;
                if (error === 'not-allowed') settle('blocked');
                else if (VOICE_ERRORS.includes(error)) { dropVoice(voice, error); settle('voice-error'); }
                else settle('ok'); // 'interrupted' / 'canceled': la cortó otro mensaje
            };
            synth.speak(utterance);
        });
    }

    // Dice un mensaje. Siempre se resuelve: al terminar la voz, por el respaldo de tiempo o,
    // ante cualquier problema, tras el tiempo de lectura (la cola nunca se queda trabada).
    async function speakNow(item) {
        const useVoice = synth && (item.force || audioEnabled());
        if (!useVoice) { await wait(readingTime(item.text)); return; }
        try {
            for (let attempt = 0; attempt < 2; attempt++) {
                const voice = await getVoice();
                if (!voice) break; // sin voz en español: solo el texto del globo
                // Chrome descarta a veces una frase dicha justo después de cancel(): pequeña espera.
                const sinceCancel = Date.now() - cancelledAt;
                if (sinceCancel < 80) await wait(80 - sinceCancel);
                if (item.finished) return;
                const result = await speakOnce(item, voice);
                if (result === 'ok') return;
                if (result === 'blocked') {
                    // Sin interacción todavía: se guarda y se dice en el primer toque o tecla.
                    pendingUnlock = item.text;
                    break;
                }
                // 'voice-error': se reintenta una vez con la siguiente voz
            }
        } catch (err) { /* se deja el tiempo de lectura */ }
        await wait(readingTime(item.text));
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
                if (!voice) return;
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
        vozElegida: getVoice,  // promesa con la voz española que se usa siempre (o null)
        tono: currentPitch, velocidad: RATE
    };
})();
