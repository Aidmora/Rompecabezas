document.addEventListener('DOMContentLoaded', () => {

    // El avatar se dibuja con js/avatar.js (plantillas del código, nunca HTML guardado).
    // Al cargar, la vista previa y el asistente pequeño ya muestran el avatar guardado, sin
    // animación; la animación corta solo aparece al cambiar de avatar o de color aquí.
    const avatarPreviewContainer = document.getElementById('avatar-preview-container');
    const avatarOptions = document.querySelectorAll('.avatar-option');
    const btnSaveAvatar = document.getElementById('btn-save-avatar');
    const btnCancelAvatar = document.getElementById('btn-cancel-avatar');

    const optionsArray = Array.from(avatarOptions);
    const columnsPerRow = 4;
    const colorOptions = Array.from(document.querySelectorAll('.color-option'));

    // Elección en curso (todavía sin guardar)
    let choice = window.Avatar ? window.Avatar.getSaved() : { id: 'hero', color: '' };

    function markSelected(group, chosen) {
        group.forEach(o => {
            o.classList.toggle('selected', o === chosen);
            o.setAttribute('aria-checked', String(o === chosen));
        });
    }

    // Marca en los selectores la elección actual (al cargar y al volver con Atrás).
    function syncSelectors() {
        const option = optionsArray.find(o => o.dataset.id === choice.id) || optionsArray[0];
        if (option) markSelected(optionsArray, option);
        const color = colorOptions.find(o => (o.dataset.color || '') === choice.color) || colorOptions[0];
        if (color) markSelected(colorOptions, color);
    }

    // Vista previa al cambiar: misma plantilla y una aparición breve (sin ella con movimiento reducido).
    function showPreview() {
        if (!avatarPreviewContainer || !window.Avatar) return;
        window.Avatar.render(avatarPreviewContainer, choice);
        avatarPreviewContainer.classList.remove('avatar-swap');
        void avatarPreviewContainer.offsetWidth; // reinicia la animación
        avatarPreviewContainer.classList.add('avatar-swap');
    }

    syncSelectors();

    avatarOptions.forEach((option, index) => {
        option.addEventListener('click', () => {
            choice = { ...choice, id: option.dataset.id };
            markSelected(optionsArray, option);
            showPreview();
        });

        option.addEventListener('keydown', (e) => {
            handleArrowNavigation(e, index, optionsArray, columnsPerRow);
        });
    });

    colorOptions.forEach((option, index) => {
        option.addEventListener('click', () => {
            choice = { ...choice, color: option.dataset.color || '' };
            markSelected(colorOptions, option);
            showPreview();
        });

        option.addEventListener('keydown', (e) => {
            handleArrowNavigation(e, index, colorOptions, colorOptions.length);
        });
    });

    // Botón Atrás: la página vuelve de la caché; se descarta lo no guardado y se muestra lo guardado.
    window.addEventListener('pageshow', (event) => {
        if (!event.persisted || !window.Avatar) return;
        choice = window.Avatar.getSaved();
        syncSelectors();
        if (btnSaveAvatar) { setSaveLabel('Guardar'); btnSaveAvatar.style.backgroundColor = ''; }
        if (avatarPreviewContainer) {
            avatarPreviewContainer.classList.remove('avatar-swap');
            window.Avatar.render(avatarPreviewContainer, choice);
        }
    });

    function handleArrowNavigation(e, currentIndex, items, columns) {
        if (!['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;

        e.preventDefault();

        const totalItems = items.length;
        const currentRow = Math.floor(currentIndex / columns);
        const currentCol = currentIndex % columns;
        const totalRows = Math.ceil(totalItems / columns);

        let newIndex = currentIndex;

        switch (e.key) {
            case 'ArrowUp':
                if (currentRow > 0) {
                    newIndex = (currentRow - 1) * columns + currentCol;
                }
                break;
            case 'ArrowDown':
                if (currentRow < totalRows - 1) {
                    const potentialIndex = (currentRow + 1) * columns + currentCol;
                    if (potentialIndex < totalItems) {
                        newIndex = potentialIndex;
                    }
                }
                break;
            case 'ArrowLeft':
                if (currentIndex > 0) {
                    newIndex = currentIndex - 1;
                }
                break;
            case 'ArrowRight':
                if (currentIndex < totalItems - 1) {
                    newIndex = currentIndex + 1;
                }
                break;
        }

        if (newIndex !== currentIndex && items[newIndex]) {
            items[newIndex].focus();
        }
    }

    // Cambia solo el texto del botón Guardar: el ícono se conserva.
    function setSaveLabel(text) {
        const label = btnSaveAvatar.querySelector('.btn-text') || btnSaveAvatar;
        label.textContent = text;
    }

    if (btnSaveAvatar) {
        btnSaveAvatar.addEventListener('click', () => {
            if (window.Avatar) window.Avatar.save(choice);
            setSaveLabel('¡Guardado!');
            btnSaveAvatar.style.backgroundColor = "var(--green-primary)";
            setTimeout(() => {
                window.location.href = 'ajustes.html';
            }, 800);
        });
    }

    if (btnCancelAvatar) {
        btnCancelAvatar.addEventListener('click', () => {
            window.location.href = 'ajustes.html';
        });
    }

});
