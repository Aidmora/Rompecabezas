# Módulo de Rompecabezas — Contexto del proyecto (TIC)

> Contexto para Claude Code. Describe qué debe ser el módulo según la especificación
> de requisitos actualizada (15 RF, 15 RNF y 30 historias de usuario), que integra el
> diagnóstico inicial, la re-evaluación de LudoMinga y la prueba del módulo con los niños.
> Autor del módulo: **Ariel Mora** (EPN, Ingeniería de Software).

## Qué es este proyecto
Módulo web de juego serio tipo **rompecabezas**, accesible, para **niños con discapacidad
intelectual leve (CI 50–70)** y funcionamiento intelectual límite (CI 70–85). Forma parte
de una plataforma de juegos serios de la EPN. Objetivo: fortalecer la **coordinación
visomotora y la motricidad fina**.

## Stack
- HTML5, CSS3 y JavaScript puro (sin frameworks). Rutas relativas, despliegue estático en Vercel.
- Web Speech API (voz), Web Audio API (sonidos), Pointer Events (arrastre), WAI-ARIA.

## Hallazgos de la prueba con los niños que motivan los cambios
- En LudoMinga, el botón que alterna entre mover y girar confundía: **nunca usar modos**.
- La retroalimentación inmediata (visual, sonido y voz) funcionó bien: conservarla.
- La pantalla de juego del módulo tenía **demasiados elementos** a la vez.
- Los niños **no entendían "Ver imagen" ni "Pista"** y al inicio **no sabían dónde tocar**.

## Requisitos funcionales

- **RF01** (Alta) Mostrar un tutorial guiado breve antes de la primera partida que explique cada elemento de la pantalla de juego.
- **RF02** (Alta) Configurar la partida: dificultad, tamaño del tablero, tipo de estímulo y tiempo.
- **RF03** (Media) Seleccionar la imagen del rompecabezas desde una galería con nombre y texto alternativo.
- **RF04** (Alta) Mover una pieza arrastrándola directamente, sin activar ningún modo previo.
- **RF05** (Alta) Girar la pieza seleccionada con un botón grande "Girar" que aparece sobre ella, sin cambiar de modo.
- **RF06** (Alta) Mover una pieza tocándola y luego tocando su destino (alternativa al arrastre).
- **RF07** (Alta) Validar de inmediato la posición y la orientación de cada pieza y terminar la partida automáticamente al completarla.
- **RF08** (Alta) Ofrecer retroalimentación multimodal (visual, sonora y por voz) de aciertos y errores, según el estímulo elegido.
- **RF09** (Alta) Mostrar la imagen de referencia mediante un botón grande y rotulado ("¿Cómo debe quedar?").
- **RF10** (Alta) Ofrecer un botón de ayuda rotulado ("Ayúdame") que muestre dónde va una pieza.
- **RF11** (Media) Presentar un asistente virtual con mensajes cortos y positivos en texto y voz.
- **RF12** (Media) Permitir jugar en modo libre (sin límite) o cronometrado con aviso previo al final.
- **RF13** (Media) Pausar y reanudar la partida mediante una ventana propia del juego.
- **RF14** (Media) Mostrar una pantalla de finalización con felicitación y resultados de la partida.
- **RF15** (Media) Permitir volver a jugar, elegir otra imagen o salir al menú con confirmación propia del juego.

## Requisitos no funcionales (con métrica)
- **RNF01** [Accesibilidad] Cumplir las pautas WCAG 2.2 nivel AA en todas las pantallas. — *Métrica:* WAVE sin errores; Matriz WCAG 2.2 AA cumplida
- **RNF02** [Accesibilidad] Contraste suficiente de textos y controles; la información no depende solo del color. — *Métrica:* Texto ≥ 4.5:1; texto grande y controles ≥ 3:1
- **RNF03** [Accesibilidad] Objetivos táctiles grandes y bien separados. — *Métrica:* Controles ≥ 44×44 px; separación ≥ 8 px
- **RNF04** [Accesibilidad] Operación completa por teclado con foco visible. — *Métrica:* 100 % de funciones por teclado; foco ≥ 2 px
- **RNF05** [Accesibilidad] Compatibilidad con lectores de pantalla (HTML semántico y ARIA). — *Métrica:* Nombres accesibles en 100 % de controles
- **RNF06** [Usabilidad cognitiva] Baja carga cognitiva en la pantalla de juego (divulgación progresiva). — *Métrica:* Máx. 3 acciones principales visibles además del tablero
- **RNF07** [Usabilidad cognitiva] Lenguaje simple con apoyo de pictogramas. — *Métrica:* Mensajes ≤ 12 palabras; ícono + texto
- **RNF08** [Usabilidad] Consistencia de ubicación, nombres y colores entre pantallas. — *Métrica:* Misma posición de navegación y asistente en todas las vistas
- **RNF09** [Accesibilidad] Control del tiempo: el niño nunca queda obligado a un límite. — *Métrica:* Modo libre disponible; aviso ≥ 30 s; opción de extender
- **RNF10** [Usabilidad (ISO 9241-11)] Niveles medibles de efectividad, eficiencia y satisfacción. — *Métrica:* SUS ≥ 68 (meta ≥ 75); ≥ 80 % completa un 3×3 sin ayuda adulta
- **RNF11** [Rendimiento] Carga rápida y recursos ligeros. — *Métrica:* Carga inicial ≤ 3 s en tablet con 4G; imágenes ≤ 300 KB
- **RNF12** [Rendimiento] Tiempo de respuesta inmediato a las acciones del niño. — *Métrica:* Retroalimentación ≤ 100 ms; animaciones ≤ 300 ms
- **RNF13** [Compatibilidad] Funcionamiento responsivo en tablets, móviles y computadoras. — *Métrica:* 360 a 1920 px sin desplazamiento horizontal; zoom 200 %
- **RNF14** [Mantenibilidad / portabilidad] Código modular, rutas relativas y despliegue estático integrable en la plataforma. — *Métrica:* HTML/CSS/JS sin frameworks; despliegue en Vercel funcional
- **RNF15** [Privacidad] No recolectar datos personales de los niños. — *Métrica:* Usuario invitado; solo almacenamiento local; sin terceros

## Historias de usuario y criterios de aceptación

### HU-F01 — Tutorial guiado antes de jugar (RF01, prioridad Alta)
Como niño jugador, quiero ver un recorrido corto antes de mi primera partida que me muestre para qué sirve cada botón, para no perderme ni estresarme cuando empiezo a jugar.
- CA1. Dado que es mi primera partida, cuando entro a la pantalla de juego, entonces aparece un tutorial de máximo 4 pasos que resalta el tablero, "¿Cómo debe quedar?", "Ayúdame" y el menú, con texto corto y voz.
- CA2. Dado que estoy en el tutorial, cuando toco "Siguiente", entonces avanza al siguiente paso; y si toco "Saltar", entonces el tutorial se cierra y empieza el juego.
- CA3. Dado que ya completé el tutorial, cuando inicio otra partida, entonces no vuelve a aparecer, pero puedo verlo otra vez desde "Instrucciones".

### HU-F02 — Configurar la partida (RF02, prioridad Alta)
Como niño jugador, quiero elegir la dificultad, el tamaño del tablero, el tipo de estímulo y el tiempo antes de jugar, para adaptar el reto a mi ritmo.
- CA1. Dado que estoy en Ajustes, cuando toco una opción, entonces se resalta con su color y una marca de selección, y la vista previa se actualiza.
- CA2. Dado que configuré la partida, cuando toco "Continuar", entonces el resumen muestra exactamente las opciones elegidas.
- CA3. Dado que cambié opciones, cuando toco "Restablecer", entonces se recuperan los valores por defecto.

### HU-F03 — Seleccionar la imagen (RF03, prioridad Media)
Como niño jugador, quiero elegir la imagen del rompecabezas desde una galería con nombres, para jugar con la imagen que más me guste.
- CA1. Dado que estoy en la galería, cuando toco una imagen, entonces se marca como seleccionada y se habilita "Continuar".
- CA2. Dado que no he elegido imagen, cuando intento continuar, entonces el botón está deshabilitado y el asistente me pide elegir una.
- CA3. Dado que uso un lector de pantalla, cuando recorro la galería, entonces cada imagen anuncia su nombre.

### HU-F04 — Mover piezas arrastrando (RF04, prioridad Alta)
Como niño jugador, quiero mover una pieza arrastrándola directamente con el dedo o el ratón, para armar el rompecabezas sin tener que activar ningún modo.
- CA1. Dado que veo el tablero, cuando arrastro una pieza y la suelto en otra posición, entonces las piezas intercambian su lugar.
- CA2. Dado cualquier nivel de dificultad, cuando muevo una pieza, entonces el arrastre funciona igual con dedo y con ratón.
- CA3. Dado que estoy jugando, cuando reviso la pantalla, entonces no existe ningún botón para cambiar entre modo "mover" y modo "rotar".

### HU-F05 — Girar la pieza seleccionada (RF05, prioridad Alta)
Como niño jugador, quiero girar una pieza con un botón grande "Girar" que aparece sobre la pieza que toqué, para orientarla correctamente sin cambiar de modo.
- CA1. Dado que toqué una pieza, cuando queda seleccionada, entonces se resalta con un borde y aparece sobre ella un botón grande "Girar".
- CA2. Dado que una pieza está seleccionada, cuando toco "Girar", entonces la pieza gira 90° con una animación corta.
- CA3. Dado que una pieza ya está en su orientación correcta, cuando la selecciono, entonces el botón "Girar" no aparece.

### HU-F06 — Mover tocando pieza y destino (RF06, prioridad Alta)
Como niño con dificultad motora fina, quiero mover una pieza tocándola y luego tocando el lugar donde quiero ponerla, para no tener que mantener el dedo presionado mientras arrastro.
- CA1. Dado que seleccioné una pieza, cuando toco otra posición del tablero, entonces la pieza se mueve allí e intercambia lugar.
- CA2. Dado que seleccioné una pieza por error, cuando la toco de nuevo fuera del botón "Girar" o toco fuera del tablero, entonces se deselecciona.
- CA3. Dado que uso este método, cuando completo el movimiento, entonces recibo la misma retroalimentación que con el arrastre.

### HU-F07 — Validación inmediata (RF07, prioridad Alta)
Como niño jugador, quiero saber al instante si la pieza quedó en el lugar y la orientación correctos, para corregir sin esperar a pulsar "Comprobar".
- CA1. Dado que coloco una pieza en su lugar correcto, cuando la suelto o la giro, entonces aparece un borde verde y una marca de correcto en menos de 100 ms.
- CA2. Dado que coloco una pieza en un lugar incorrecto, cuando la suelto, entonces no se marca como correcta y no se me penaliza.
- CA3. Dado que todas las piezas están correctas, cuando coloco la última, entonces la partida termina sola y muestra la felicitación.

### HU-F08 — Retroalimentación multimodal (RF08, prioridad Alta)
Como niño jugador, quiero ver, oír y escuchar en voz cuando acierto o me equivoco, para entender mis aciertos y errores sin depender de un solo sentido.
- CA1. Dado que elegí el estímulo "Ambos", cuando acierto, entonces veo una marca verde de correcto, escucho un sonido alegre y una frase positiva.
- CA2. Dado que me equivoco, cuando suelto la pieza, entonces recibo una indicación suave (sin colores agresivos ni mensajes negativos).
- CA3. Dado que elegí "Visual" o "Auditivo", cuando juego, entonces solo recibo la retroalimentación del tipo elegido además de la visual básica.

### HU-F09 — Ver cómo debe quedar (RF09, prioridad Alta)
Como niño jugador, quiero un botón grande y claro "¿Cómo debe quedar?" con la miniatura de la imagen, para saber qué figura tengo que armar.
- CA1. Dado que estoy jugando, cuando miro la pantalla, entonces el botón muestra la miniatura y el texto "¿Cómo debe quedar?".
- CA2. Dado que toco el botón, cuando se abre la ventana, entonces veo la imagen grande y centrada con un botón "Cerrar".
- CA3. Dado que es mi primera partida, cuando aparece el botón, entonces el asistente explica en voz para qué sirve.

### HU-F10 — Pedir ayuda (RF10, prioridad Alta)
Como niño jugador, quiero un botón "Ayúdame" con dibujo de bombillo que me muestre dónde va una pieza, para avanzar cuando me quedo trabado.
- CA1. Dado que estoy jugando, cuando toco "Ayúdame", entonces se resalta una pieza y su lugar correcto con una animación y la voz lo explica.
- CA2. Dado que miro el botón, cuando lo veo, entonces tiene ícono y texto, no solo un ícono.
- CA3. Dado que pasan 20 segundos sin progreso, cuando sigo trabado, entonces el asistente me sugiere usar "Ayúdame".

### HU-F11 — Asistente que me acompaña (RF11, prioridad Media)
Como niño jugador, quiero que la mascota me dé indicaciones cortas y ánimo en texto y en voz, para sentirme acompañado y saber qué hacer.
- CA1. Dado que el asistente habla, cuando muestra un mensaje, entonces tiene como máximo 12 palabras y un tono positivo.
- CA2. Dado que elegí estímulo auditivo o ambos, cuando aparece un mensaje, entonces se lee en voz alta en español.
- CA3. Dado que no escuché el mensaje, cuando toco el botón de repetir, entonces se vuelve a leer.

### HU-F12 — Jugar con o sin tiempo (RF12, prioridad Media)
Como niño jugador, quiero elegir jugar en modo libre o con tiempo, para decidir si quiero un reto con reloj o jugar tranquilo.
- CA1. Dado que elegí modo libre, cuando juego, entonces el cronómetro cuenta hacia arriba y la partida no termina por tiempo.
- CA2. Dado que elegí modo cronometrado, cuando quedan 30 segundos, entonces recibo un aviso visual y por voz.
- CA3. Dado que se acaba el tiempo, cuando llega a cero, entonces aparece un mensaje amable con "Reintentar", "Más tiempo" y "Volver".

### HU-F13 — Pausar el juego (RF13, prioridad Media)
Como niño jugador, quiero pausar y continuar la partida cuando lo necesite, para descansar sin perder mi avance.
- CA1. Dado que estoy jugando, cuando toco "Pausa", entonces el cronómetro se detiene y aparece una ventana propia del juego.
- CA2. Dado que estoy en pausa, cuando toco "Continuar", entonces el tiempo sigue desde donde quedó.
- CA3. Dado que la ventana de pausa está abierta, cuando presiono Escape, entonces se cierra y vuelvo al juego.

### HU-F14 — Celebrar al terminar (RF14, prioridad Media)
Como niño jugador, quiero ver una pantalla de felicitación con mis resultados al completar el rompecabezas, para sentirme motivado y querer seguir jugando.
- CA1. Dado que completé el rompecabezas, cuando termina la partida, entonces aparece una pantalla celebratoria con tiempo, movimientos, puntaje y dificultad.
- CA2. Dado que aparece la felicitación, cuando se muestra, entonces escucho un sonido de victoria y una frase de felicitación.
- CA3. Dado que uso lector de pantalla, cuando aparece la pantalla, entonces se anuncia el resultado.

### HU-F15 — Volver a jugar o salir (RF15, prioridad Media)
Como niño jugador, quiero volver a jugar, elegir otra imagen o salir al menú fácilmente, para seguir jugando o terminar sin perder mi avance por error.
- CA1. Dado que terminé, cuando veo los resultados, entonces tengo los botones "Jugar de nuevo", "Otra imagen" y "Menú".
- CA2. Dado que estoy en una partida, cuando toco "Salir", entonces aparece una ventana propia del juego (no la del navegador) con "Seguir jugando" destacado.
- CA3. Dado que abrí la confirmación por error, cuando toco "Seguir jugando" o presiono Escape, entonces vuelvo al juego sin perder nada.

### HU-NF01 — Juego accesible (RNF01, prioridad Alta)
Como niño con discapacidad intelectual leve, quiero que el juego cumpla las pautas de accesibilidad, para usarlo de forma autónoma.
- CA1. Dado el módulo desplegado, cuando se evalúa con WAVE, entonces no presenta errores.
- CA2. Dado la Matriz de Evaluación WCAG 2.2, cuando se revisan los cuatro principios, entonces se cumple el nivel AA.
- CA3. Dado ARC Toolkit y TAW, cuando se analiza el sitio, entonces no hay problemas automáticos críticos.

### HU-NF02 — Ver bien textos y botones (RNF02, prioridad Alta)
Como niño jugador, quiero distinguir claramente los textos, botones y piezas, para no confundirme al leer o tocar.
- CA1. Dado cualquier pantalla, cuando se mide el contraste, entonces el texto normal tiene al menos 4.5:1 y el texto grande y los controles al menos 3:1.
- CA2. Dado que una pieza está correcta, cuando se marca, entonces además del color verde se muestra una marca de correcto.
- CA3. Dado un estado de error o selección, cuando se muestra, entonces no se comunica solo con color.

### HU-NF03 — Botones fáciles de tocar (RNF03, prioridad Alta)
Como niño con dificultad motora fina, quiero que los botones y las piezas sean grandes y estén separados, para tocarlos sin equivocarme.
- CA1. Dado cualquier control, cuando se mide, entonces su área táctil es de al menos 44×44 px.
- CA2. Dado dos controles cercanos, cuando se mide su separación, entonces es de al menos 8 px.
- CA3. Dado un tablero 5×5 en tablet, cuando se muestra, entonces cada pieza mide al menos 60 px.

### HU-NF04 — Jugar con teclado (RNF04, prioridad Alta)
Como niño que no puede usar pantalla táctil, quiero jugar usando solo el teclado, para tener la misma experiencia que los demás.
- CA1. Dado cualquier función, cuando uso Tab, Enter, Espacio y flechas, entonces puedo realizarla.
- CA2. Dado que navego con teclado, cuando un elemento recibe foco, entonces se ve un contorno de al menos 2 px.
- CA3. Dado que se abre una ventana, cuando navego, entonces el foco queda dentro de ella y Escape la cierra.

### HU-NF05 — Compatible con lector de pantalla (RNF05, prioridad Media)
Como usuario de tecnologías de apoyo, quiero que el lector de pantalla describa correctamente el juego, para saber qué está pasando.
- CA1. Dado cualquier página, cuando se carga, entonces tiene lang="es", estructura semántica y enlace para saltar al contenido.
- CA2. Dado cualquier botón o pieza, cuando recibe foco, entonces anuncia su nombre, posición y estado.
- CA3. Dado un cambio en el juego, cuando ocurre, entonces se anuncia una sola vez mediante una única región aria-live.

### HU-NF06 — Pantalla de juego sencilla (RNF06, prioridad Alta)
Como niño jugador, quiero ver en la pantalla de juego solo lo necesario, para no confundirme ni estresarme.
- CA1. Dado la pantalla de juego, cuando se muestra, entonces hay como máximo 3 acciones principales visibles además del tablero ("¿Cómo debe quedar?", "Ayúdame" y "Menú").
- CA2. Dado las opciones secundarias (instrucciones, pausa, salir), cuando las busco, entonces están agrupadas dentro del menú.
- CA3. Dado la pantalla de juego, cuando juego, entonces no hay animaciones ni elementos decorativos que distraigan.

### HU-NF07 — Mensajes fáciles de entender (RNF07, prioridad Media)
Como niño jugador, quiero que las instrucciones y mensajes usen palabras sencillas y dibujos, para entender qué hacer.
- CA1. Dado cualquier instrucción o mensaje, cuando se muestra, entonces tiene como máximo 12 palabras.
- CA2. Dado cualquier botón de acción, cuando se muestra, entonces combina ícono y texto.
- CA3. Dado el contenido textual, cuando lo revisa una docente, entonces lo valida como adecuado para la población.

### HU-NF08 — Todo en el mismo lugar (RNF08, prioridad Media)
Como niño jugador, quiero que los botones, la mascota y la navegación estén siempre en el mismo lugar, para aprender rápido cómo usar el juego.
- CA1. Dado cualquier pantalla, cuando la abro, entonces la navegación y el asistente están en la misma posición.
- CA2. Dado una misma acción (por ejemplo "Regresar"), cuando aparece en distintas pantallas, entonces tiene el mismo nombre, ícono y color.
- CA3. Dado los títulos, cuando se muestran, entonces usan el mismo estilo en todas las pantallas.

### HU-NF09 — El tiempo no me presiona (RNF09, prioridad Alta)
Como niño jugador, quiero no estar obligado a terminar en un tiempo fijo, para jugar sin estrés.
- CA1. Dado los ajustes, cuando elijo el tiempo, entonces el modo libre siempre está disponible.
- CA2. Dado el modo cronometrado, cuando quedan 30 segundos, entonces recibo un aviso.
- CA3. Dado que se acaba el tiempo, cuando aparece el mensaje, entonces puedo pedir más tiempo.

### HU-NF10 — Usabilidad medible (RNF10, prioridad Alta)
Como docente / investigador, quiero que el módulo alcance niveles de usabilidad medibles con los niños, para demostrar que el juego es efectivo, eficiente y satisfactorio.
- CA1. Dado la aplicación del cuestionario SUS, cuando se calcula el promedio, entonces es de al menos 68 puntos (meta 75).
- CA2. Dado una partida 3×3 en nivel fácil, cuando la juegan los niños, entonces al menos el 80 % la completa sin ayuda de un adulto.
- CA3. Dado el Focus Group de validación, cuando se analizan las respuestas, entonces la mayoría reporta satisfacción en las cuatro categorías.

### HU-NF11 — Carga rápida (RNF11, prioridad Media)
Como niño jugador, quiero que el juego cargue rápido en la tablet, para no aburrirme esperando.
- CA1. Dado una tablet con conexión 4G, cuando abro el juego, entonces la pantalla inicial carga en 3 segundos o menos.
- CA2. Dado las imágenes del juego, cuando se revisan, entonces cada una pesa 300 KB o menos.
- CA3. Dado la carga de recursos, cuando ocurre, entonces la interfaz no se bloquea.

### HU-NF12 — Respuesta inmediata (RNF12, prioridad Media)
Como niño jugador, quiero que el juego responda en el instante en que toco o muevo algo, para entender la relación entre mi acción y el resultado.
- CA1. Dado una acción del niño, cuando la realiza, entonces la retroalimentación aparece en 100 ms o menos.
- CA2. Dado una animación, cuando se ejecuta, entonces dura 300 ms o menos.
- CA3. Dado el arrastre de una pieza, cuando la muevo, entonces sigue mi dedo sin retrasos perceptibles.

### HU-NF13 — Funciona en cualquier pantalla (RNF13, prioridad Media)
Como niño jugador, quiero usar el juego en tablet, celular o computadora, para jugar en el dispositivo que tenga a mano.
- CA1. Dado pantallas entre 360 y 1920 px, cuando abro el juego, entonces no hay desplazamiento horizontal ni contenido cortado.
- CA2. Dado Chrome, Edge y Safari actuales, cuando juego, entonces todas las funciones operan igual.
- CA3. Dado un zoom del 200 %, cuando navego, entonces no se pierde contenido ni funcionalidad.

### HU-NF14 — Fácil de mantener e integrar (RNF14, prioridad Media)
Como desarrollador de la plataforma, quiero que el código sea modular y use rutas relativas, para integrar y mantener el módulo en la plataforma de juegos serios.
- CA1. Dado el código fuente, cuando se revisa, entonces usa HTML, CSS y JavaScript sin frameworks obligatorios y con rutas relativas.
- CA2. Dado un servidor estático (Vercel), cuando se despliega, entonces el módulo funciona sin configuración adicional.
- CA3. Dado el repositorio, cuando se revisa el historial, entonces tiene commits descriptivos y una configuración centralizada.

### HU-NF15 — Protección de datos (RNF15, prioridad Alta)
Como representante del niño, quiero que el juego no recoja datos personales de mi hijo, para proteger su privacidad.
- CA1. Dado el inicio del juego, cuando se usa, entonces funciona como usuario invitado sin pedir nombre real ni datos identificables.
- CA2. Dado las preferencias del juego, cuando se guardan, entonces se almacenan solo en el navegador del dispositivo.
- CA3. Dado el sitio desplegado, cuando se revisa, entonces no usa cookies de terceros ni analítica que identifique al niño.

## Cómo trabajar en este repositorio
- Compara el código con esta especificación antes de cambiar nada.
- Haz cambios **pequeños y enfocados**: una historia de usuario o un arreglo por vez.
- **NO hagas commits.** El autor (Ariel) revisa y hace los commits con su propia cuenta de GitHub.
  Deja los cambios en el working tree y sugiere el mensaje de commit en español, estilo
  convencional (`feat:`, `fix:`, `a11y:`, `style:`, `docs:`), indicando la HU que atiende.
- No agregues dependencias externas ni frameworks. No recolectes datos personales.
- Después de cada cambio, indica cómo probarlo (táctil, ratón, teclado y lector de pantalla).
