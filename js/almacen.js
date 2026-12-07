/*
 * Acceso protegido al almacenamiento del navegador (localStorage y sessionStorage).
 * Si el navegador lo bloquea (modo privado, permisos, iframe aislado) o los datos están
 * dañados, nada lanza error: las lecturas devuelven el valor por defecto y las escrituras
 * simplemente no se guardan. Así el módulo funciona igual sin almacenamiento.
 *
 * Uso:
 *   almacen.get('clave')                 → texto o null
 *   almacen.set('clave', 'valor')        → true si se guardó
 *   almacen.getJSON('clave', porDefecto) → objeto leído o porDefecto
 *   almacen.parse(texto, porDefecto)     → JSON.parse sin lanzar error
 *   almacen.session.get / set / remove   → lo mismo, en sessionStorage (dura la sesión)
 */
(function () {
    function safeStorage(name) {
        return {
            get(key) {
                try { return window[name].getItem(key); } catch (err) { return null; }
            },
            set(key, value) {
                try { window[name].setItem(key, value); return true; } catch (err) { return false; }
            },
            remove(key) {
                try { window[name].removeItem(key); } catch (err) { /* nada que quitar */ }
            }
        };
    }

    function parse(text, fallback) {
        if (text === null || text === undefined || text === '') return fallback;
        try { return JSON.parse(text); } catch (err) { return fallback; }
    }

    const local = safeStorage('localStorage');
    window.almacen = {
        get: local.get,
        set: local.set,
        remove: local.remove,
        parse,
        getJSON: (key, fallback) => parse(local.get(key), fallback),
        session: safeStorage('sessionStorage')
    };
})();
