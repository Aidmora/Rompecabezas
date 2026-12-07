/*
 * Asistente virtual (avatar): un solo lugar para elegirlo, dibujarlo y recordarlo.
 *
 * Se carga en el <head> de todas las páginas, antes de pintar:
 *  - Lee la elección guardada (identificador y color) dentro de try/catch; si falla o no es
 *    válida, usa el héroe por defecto.
 *  - Dibuja cada contenedor con atributo data-avatar en cuanto el navegador lo lee, así nunca
 *    se ve primero otro avatar. Mientras tanto, el CSS mantiene ocultos los contenedores.
 *  - Al volver con el botón Atrás (caché del navegador, pageshow.persisted) se vuelve a dibujar.
 *
 * Seguridad: el avatar se arma con las plantillas de este archivo a partir de un identificador;
 * nunca se inserta HTML guardado en localStorage. El color solo puede ser uno de COLORS.
 *
 * Uso en HTML:  <div class="mascot-vector-container" data-avatar aria-hidden="true"></div>
 *               data-avatar="robot" dibuja siempre ese avatar (miniaturas de Personalizar).
 * Uso en JS:    Avatar.getSaved(), Avatar.save({ id, color }), Avatar.render(contenedor, elección)
 * Los degradados (url(#global...)) están definidos en el <svg><defs> de cada página.
 */
(function () {
    // Dibujos de los avatares (viewBox 0 0 400 550). Identificadores iguales a los de asistente.html.
    const TEMPLATES = {
        'hero': '<path d="M130,140 Q60,250 80,450 L320,450 Q340,250 270,140 Z" fill="url(#globalCapeGradient)"/><path d="M130,140 Q100,250 110,450 L140,450 Q130,300 150,140 Z" fill="#991B1B" opacity="0.4"/><path d="M270,140 Q300,250 290,450 L260,450 Q270,300 250,140 Z" fill="#991B1B" opacity="0.4"/><g transform="translate(0, -10)"><path d="M165,280 Q150,350 155,400 L160,450 L195,450 L198,330 L190,280 Z" fill="url(#globalSuitGradient)"/><path d="M235,280 Q250,350 245,400 L240,450 L205,450 L202,330 L210,280 Z" fill="url(#globalSuitGradient)"/><path d="M158,380 L197,380 L195,450 L160,450 Z" fill="#DC2626"/><path d="M158,380 L178,400 L197,380" fill="#B91C1C"/><path d="M242,380 L203,380 L205,450 L240,450 Z" fill="#DC2626"/><path d="M242,380 L222,400 L203,380" fill="#B91C1C"/></g><path d="M165,270 L235,270 L235,290 L210,320 L190,320 L165,290 Z" fill="#1E40AF"/><path d="M140,140 L260,140 L250,200 L235,280 L165,280 L150,200 Z" fill="url(#globalSuitGradient)"/><path d="M150,180 Q200,210 250,180 Q200,230 150,180" fill="#172554" opacity="0.2"/><path d="M200,180 L200,220" stroke="#172554" stroke-width="2" opacity="0.2"/><path d="M185,230 L215,230 L210,245 L190,245 Z" fill="#172554" opacity="0.15"/><path d="M188,250 L212,250 L210,265 L190,265 Z" fill="#172554" opacity="0.15"/><rect x="165" y="270" width="70" height="15" fill="url(#globalGoldGradient)" rx="2"/><circle cx="200" cy="277" r="12" fill="url(#globalGoldGradient)" stroke="#B45309" stroke-width="2"/><path d="M195,272 L200,282 L205,272" fill="none" stroke="#B45309" stroke-width="2"/><path d="M140,145 Q110,145 105,180 Q100,210 120,225" fill="none" stroke="url(#globalSkinGradient)" stroke-width="28" stroke-linecap="round"/><circle cx="140" cy="150" r="22" fill="url(#globalSuitGradient)"/><path d="M260,145 Q290,145 295,180 Q300,210 280,225" fill="none" stroke="url(#globalSkinGradient)" stroke-width="28" stroke-linecap="round"/><circle cx="260" cy="150" r="22" fill="url(#globalSuitGradient)"/><circle cx="120" cy="225" r="16" fill="#DC2626"/><circle cx="280" cy="225" r="16" fill="#DC2626"/><path d="M110,215 L130,215 L125,235 L115,235 Z" fill="#991B1B" opacity="0.5"/><path d="M270,215 L290,215 L285,235 L275,235 Z" fill="#991B1B" opacity="0.5"/><path d="M185,130 L215,130 L215,150 L185,150 Z" fill="#F5C19B"/><path d="M185,145 Q200,155 215,145" fill="none" stroke="#E5B085" stroke-width="2"/><path d="M175,80 L225,80 L225,100 Q225,135 200,135 Q175,135 175,100 Z" fill="url(#globalSkinGradient)"/><ellipse cx="172" cy="100" rx="5" ry="8" fill="url(#globalSkinGradient)"/><ellipse cx="228" cy="100" rx="5" ry="8" fill="url(#globalSkinGradient)"/><path d="M175,80 L225,80 L225,95 Q225,115 200,115 Q175,115 175,95 Z" fill="#2563EB"/><path d="M200,80 L200,90 L185,90" fill="none" stroke="#1D4ED8" stroke-width="1" opacity="0.5"/><path d="M180,92 Q190,88 198,92 L196,98 L182,98 Z" fill="white"/><path d="M202,92 Q210,88 220,92 L218,98 L204,98 Z" fill="white"/><path d="M200,105 L196,115 L204,115 Z" fill="#E5B085" opacity="0.6"/><path d="M190,125 Q200,128 210,125" fill="none" stroke="#A85D36" stroke-width="2" stroke-linecap="round"/><path d="M192,128 L208,128" fill="none" stroke="#D69E76" stroke-width="1" opacity="0.5"/><path d="M172,80 Q165,60 180,50 Q200,35 220,50 Q235,60 228,80 L225,80 Q200,60 175,80 Z" fill="#111827"/><path d="M220,50 Q230,40 225,60" fill="none" stroke="#1F2937" stroke-width="2"/><path d="M190,165 L210,165 L200,205 Z" fill="url(#globalGoldGradient)" stroke="#B45309" stroke-width="1"/><path d="M194,170 L206,170 L200,195 Z" fill="#FEF3C7" opacity="0.4"/><ellipse cx="260" cy="145" rx="10" ry="5" fill="white" opacity="0.2" transform="rotate(-45 260 145)"/><ellipse cx="140" cy="145" rx="10" ry="5" fill="white" opacity="0.2" transform="rotate(45 140 145)"/>',
        'robot': '<path d="M165,300 L160,450 L195,450 L200,300 Z" fill="#6B7280"/><path d="M235,300 L240,450 L205,450 L200,300 Z" fill="#6B7280"/><rect x="155" y="380" width="45" height="70" rx="5" fill="url(#globalMetalGradient)"/><rect x="200" y="380" width="45" height="70" rx="5" fill="url(#globalMetalGradient)"/><rect x="140" y="140" width="120" height="160" rx="20" ry="20" fill="url(#globalMetalGradient)" stroke="#4B5563" stroke-width="4"/><rect x="160" y="170" width="80" height="60" rx="5" fill="#1F2937"/><circle cx="180" cy="200" r="10" fill="url(#globalBlueEye)"/><circle cx="220" cy="200" r="10" fill="url(#globalBlueEye)"/><rect x="170" y="250" width="60" height="10" rx="2" fill="#374151"/><path d="M120,180 L140,180 L140,250 L120,250 Q100,215 120,180" fill="url(#globalMetalGradient)"/><path d="M280,180 L260,180 L260,250 L280,250 Q300,215 280,180" fill="url(#globalMetalGradient)"/><line x1="200" y1="140" x2="200" y2="100" stroke="#4B5563" stroke-width="6"/><circle cx="200" cy="90" r="15" fill="#EF4444"/>',
        'pet': '<path d="M150,300 L140,450 L170,450 L180,300 Z" fill="url(#globalDogFur)"/><path d="M250,300 L260,450 L230,450 L220,300 Z" fill="url(#globalDogFur)"/><path d="M130,200 Q200,100 270,200 L270,350 Q200,400 130,350 Z" fill="url(#globalDogFur)"/><ellipse cx="200" cy="350" rx="30" ry="20" fill="#FEF3C7"/><circle cx="200" cy="220" r="70" fill="url(#globalDogFur)"/><path d="M140,160 L130,220 L160,200 Z" fill="#92400E"/><path d="M260,160 L270,220 L240,200 Z" fill="#92400E"/><circle cx="180" cy="210" r="8" fill="#1F2937"/><circle cx="220" cy="210" r="8" fill="#1F2937"/><ellipse cx="200" cy="240" rx="15" ry="10" fill="#1F2937"/><path d="M200,250 Q200,270 210,260" fill="none" stroke="#FEF3C7" stroke-width="3"/><rect x="180" y="300" width="40" height="10" fill="#DC2626"/><circle cx="200" cy="315" r="8" fill="#FCD34D"/>',
        'hero-alt': '<path d="M130,140 Q60,250 80,450 L320,450 Q340,250 270,140 Z" fill="url(#globalAltCape)"/><g transform="translate(0, -10)"><path d="M165,280 Q150,350 155,400 L160,450 L195,450 L198,330 L190,280 Z" fill="url(#globalAltSuit)"/><path d="M235,280 Q250,350 245,400 L240,450 L205,450 L202,330 L210,280 Z" fill="url(#globalAltSuit)"/><path d="M158,380 L197,380 L195,450 L160,450 Z" fill="#4B5563"/><path d="M242,380 L203,380 L205,450 L240,450 Z" fill="#4B5563"/></g><path d="M140,140 L260,140 L250,200 L235,280 L165,280 L150,200 Z" fill="url(#globalAltSuit)"/><rect x="165" y="270" width="70" height="15" fill="#FCD34D"/><path d="M140,145 Q110,145 105,180 Q100,210 120,225" fill="none" stroke="url(#globalSkinGradientAlt)" stroke-width="28" stroke-linecap="round"/><circle cx="140" cy="150" r="22" fill="url(#globalAltSuit)"/><path d="M260,145 Q290,145 295,180 Q300,210 280,225" fill="none" stroke="url(#globalSkinGradientAlt)" stroke-width="28" stroke-linecap="round"/><circle cx="260" cy="150" r="22" fill="url(#globalAltSuit)"/><circle cx="120" cy="225" r="16" fill="#4B5563"/><circle cx="280" cy="225" r="16" fill="#4B5563"/><path d="M185,130 L215,130 L215,150 L185,150 Z" fill="#F5C19B"/><path d="M175,80 L225,80 L225,100 Q225,135 200,135 Q175,135 175,100 Z" fill="url(#globalSkinGradientAlt)"/><path d="M170,85 Q200,110 230,85 L230,65 Q200,90 170,65 Z" fill="#10B981"/><circle cx="185" cy="95" r="3" fill="white"/><circle cx="215" cy="95" r="3" fill="white"/><path d="M172,80 Q165,60 180,50 Q200,35 220,50 Q235,60 228,80 L225,80 Q200,60 175,80 Z" fill="#1F2937"/>'
    };
    const DEFAULT_ID = 'hero';
    // Colores del selector de Personalizar ('' = colores originales).
    const COLORS = ['', '#DC2626', '#2563EB', '#15803D', '#F59E0B', '#7C3AED'];
    // Rellenos que forman el "color principal" de cada personaje (traje, metal o pelaje).
    const MAIN_FILLS = [
        'url(#globalSuitGradient)', 'url(#globalAltSuit)', 'url(#globalMetalGradient)', 'url(#globalDogFur)',
        '#2563EB', '#1E40AF', '#10B981'
    ];
    const KEY_ID = 'savedAvatarId';
    const KEY_COLOR = 'savedAvatarColor';
    const KEY_OLD_SVG = 'savedAvatarSVG'; // formato anterior (HTML completo): ya no se usa

    function storageGet(key) {
        try { return localStorage.getItem(key); } catch (err) { return null; }
    }

    function normalize(choice) {
        const id = choice && Object.prototype.hasOwnProperty.call(TEMPLATES, choice.id) ? choice.id : DEFAULT_ID;
        const color = choice && COLORS.includes(choice.color) ? choice.color : '';
        return { id, color };
    }

    function getSaved() {
        return normalize({ id: storageGet(KEY_ID), color: storageGet(KEY_COLOR) || '' });
    }

    function save(choice) {
        const { id, color } = normalize(choice);
        try {
            localStorage.setItem(KEY_ID, id);
            localStorage.setItem(KEY_COLOR, color);
            localStorage.removeItem(KEY_OLD_SVG);
            return true;
        } catch (err) {
            return false;
        }
    }

    // Construye el SVG desde la plantilla (texto del propio código, no del almacenamiento).
    function build(choice) {
        const { id, color } = normalize(choice);
        const markup = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 550" class="avatar-svg" ' +
            'aria-hidden="true" focusable="false">' + TEMPLATES[id] + '</svg>';
        const parsed = new DOMParser().parseFromString(markup, 'image/svg+xml').documentElement;
        const svg = document.importNode(parsed, true);
        if (color) {
            svg.querySelectorAll('[fill], [stroke]').forEach(el => {
                if (MAIN_FILLS.includes(el.getAttribute('fill'))) el.setAttribute('fill', color);
                if (MAIN_FILLS.includes(el.getAttribute('stroke'))) el.setAttribute('stroke', color);
            });
        }
        return svg;
    }

    // data-avatar vacío = la elección guardada; data-avatar="robot" = siempre ese avatar.
    function render(container, choice) {
        const fixed = container.getAttribute('data-avatar');
        const finalChoice = normalize(choice || (fixed ? { id: fixed, color: '' } : getSaved()));
        if (container.dataset.avatarShown === finalChoice.id + '|' + finalChoice.color && container.firstElementChild) return;
        container.replaceChildren(build(finalChoice));
        container.dataset.avatarShown = finalChoice.id + '|' + finalChoice.color;
    }

    function renderAll() {
        document.querySelectorAll('[data-avatar]').forEach(el => render(el));
    }

    // Antes de pintar: los contenedores quedan ocultos (CSS) y se dibujan apenas aparecen.
    const root = document.documentElement;
    root.classList.add('avatar-pending');
    let observer = null;
    if ('MutationObserver' in window) {
        observer = new MutationObserver(mutations => {
            mutations.forEach(m => m.addedNodes.forEach(node => {
                if (node.nodeType !== 1) return;
                if (node.hasAttribute('data-avatar')) render(node);
                node.querySelectorAll && node.querySelectorAll('[data-avatar]').forEach(el => render(el));
            }));
        });
        observer.observe(root, { childList: true, subtree: true });
    }
    document.addEventListener('DOMContentLoaded', () => {
        if (observer) observer.disconnect();
        renderAll();
        root.classList.remove('avatar-pending');
    });

    // Botón Atrás: la página vuelve de la caché sin recargarse; se redibuja con la elección actual.
    window.addEventListener('pageshow', (event) => {
        if (event.persisted) renderAll();
    });

    window.Avatar = { COLORS, getSaved, save, build, render, renderAll };
})();