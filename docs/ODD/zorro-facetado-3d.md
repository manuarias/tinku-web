# Zorro 3D facetado papercraft

Retomar el zorro colorado como acento del sitio con un enfoque 3D facetado estilo papercraft: reproducir primero el motor del collie de ram4.dev como laboratorio local (no publicable) y validar con una compuerta temprana si una malla facetada propia del zorro lee como la referencia "Little Fox".

## Specs

- S1: "che, quiero seguir con la idea de el zorro 3d con estilo facetado papercraft." — Retomar la exploración del zorro colorado (`design/zorro-colorado/design.json`) cambiando el enfoque: el zorro SVG papercraft articulado no convenció ("esta muy lejos de la imagen, esta raro").
- S2: "estaba pensando que copiemos el collie que teniamos de ejemplo y una vez que lo reproduzcamos, ver como modificarlo para que parezca un zorro." — Reproducir el motor del collie de ram4.dev como laboratorio local y estudiar qué se reusa para el zorro. El atlas, la malla y el shader del collie son arte de terceros: se copia la técnica; los assets del collie no se publican ni se commitean.
- S3: "ok, dale, veamos a donde nos lleva." — Ejecutar el plan acordado y seguir según lo que muestre cada compuerta.
- S4: Referencia visual: foto "Little Fox" papercraft (`/tmp/ref-fox.jpg`) — zorro colorado sentado, facetas planas, orejas grandes triangulares con interior marrón oscuro, hocico y mejillas blancas en punta, peto blanco, patas delanteras con medias marrones, cola tupida con punta blanca, nariz y ojos oscuros. Paleta: `--fox-coat:#f08a2e`, `--fox-deep:#c96a22`, `--fox-gold:#ffb24d`, `--fox-cream:#f7efe1`, `--fox-brown:#824a28`, `--fox-dark:#4a2c1b`.
- S5: "Pulir la malla y después hornear" — elección del usuario en la compuerta.
- S6: "sigo con tema de la cola. Comienza super fina y de golpe tiene como un pompon. debería ser mas organico ese crecimiento, para que parezca mas una cola de zorro" — la cola engrosa progresivamente desde la base y se funde con la punta blanca.
- S7: "el lado del cuerpo pegado a la cola se mueve con la cola, queda raro." — la deformación de la cola no debe arrastrar la cadera/cuerpo.
- S8: "la calidad en general del dibujo es mala, muy pixelada." — subir la resolución del atlas y muestrear suave (sin pixelado).
- S9: "en lugar de salcar, me gustaría que se pare en 4 patas, pero no se si esto es muy complejo. o que botece." — reemplazar el salto por bostezo y pararse en 4 patas.
- S10: "Lo que quiero es que se pare solo cuando el mouse se acerque bastante al zorro, cuando este lejo que bostece y lo siga con la mirada cuando esta a medio camino." — comportamiento por proximidad del puntero: lejos → bosteza; a medio camino → sigue con la mirada; bastante cerca → se para en 4 patas.
- S11: "y todo el resto si avancemos" — avanzar con lo pendiente: optimización de peso de los assets e integración del zorro al sitio.

## Tasks

- T1 — Lab del collie local (S2): hecho. `.lab/collie/` (excluido de git; arte de terceros). route: writer. commit: none.
- T2 — Malla facetada del zorro + compuerta (S1, S3, S4): hecho. commit: b2dfde2, 020c656.
- T3 — Decisión tras la compuerta (S3, S5): hecho. route: parent. commit: none.
- T4 — Atlas 40 vistas + malla proxy (S2, S3, S5): hecho. commit: 9f370cf, da43c5d.
- T5 — Lab WebGL tipo collie (S2, S3): hecho. commit: c41082a.
- T6 — Evaluación en navegador (S3): hecho. Feedback del usuario en L7, L8, L10, L14. route: parent. commit: none.
- T7 — Cola orgánica + rebake (S6): hecho. commit: ba48bb9.
- T8 — Calidad + cola aislada + bostezo (S7, S8, S9): hecho. commit: f8fae73.
- T9 — Pose de pie en 4 patas (S9): hecho. Gate 89d8f98, pulido 987cc25, rig 2c946cb (atlas de pie 5760×3050 1.76 MB, proxy 3266 v / 6524 t recall ≥99.71%, rig por pose en JSON, motor de dos poses con disolución dithered y gesto `pararse`, verify-lab s5 36 checks OK). route: writer. commit: 89d8f98, 987cc25, 2c946cb.
- T10 — Comportamiento por proximidad del puntero (S10): pendiente. Lejos → bosteza; a medio camino → sigue con la mirada; bastante cerca → se para en 4 patas; histéresis + debounce; touch/pointerleave/reduced-motion; textos de ayuda; verify-lab s6. route: writer. commit: pending.
- T11 — Optimización de peso (S11): pendiente. Atlases a WebP (cwebp/dwebp disponibles como herramientas de desarrollo), lazy-load de la pose de pie, reporte de bytes y calidad; re-verify. route: writer. commit: pending.
- T12 — Integración del zorro al sitio (S3, S11): pendiente. Guardián en el hero (canvas con el engine, assets optimizados en public/, carga diferida), a11y (role img, aria, teclado, reduced-motion), tema Noche/Papel, CSP/tests/build del sitio. route: writer. commit: pending.

## Log

- L1 (usuario): "che, quiero seguir con la idea de el zorro 3d con estilo facetado papercraft. Creo que estabamos en un worktree con esta exploración. estaba pensando que copiemos el collie que teniamos de ejemplo y una vez que lo reproduzcamos, ver como modificarlo para que parezca un zorro. lo ves viable o muy costoso o complejo>?"
- L2 (usuario): "ok, dale, veamos a donde nos lleva."
- L3 (hallazgo): el collie de ram4.dev es un rig 2.5D WebGL sin dependencias: atlas de 40 vistas pre-renderizadas, malla de silueta triangulada y shader que deforma regiones, elige vistas por yaw con dither, recolorea con rampas y dibuja pestañeo/bostezo. No incluye el modelo 3D fuente.
- L4 (decisión): copiar la arquitectura del collie, no su arte. El costo real está en la malla facetada del zorro (riesgo estético).
- L5 (usuario, decisión tras la compuerta): "Pulir la malla y después hornear".
- L6 (evidencia): compuerta commiteada en b2dfde2; pulido en 020c656.
- L7 (usuario, feedback de la cola): "te dejo un comment, si no lo hiciste, la cola sale del costdo, esta medio rarito eso." — rabo naranja que sale del lomo y rodea la cadera (`9f370cf`).
- L8 (usuario, feedback de la cola): "sigo con tema de la cola. Comienza super fina y de golpe tiene como un pompon. debería ser mas organico ese crecimiento, para que parezca mas una cola de zorro" — T7 (S6).
- L9 (evidencia): T5 commiteado en c41082a; T4 en 9f370cf y da43c5d; T7 commiteado en ba48bb9.
- L10 (usuario, feedback del lab): "ok mucho mejor. el lado del cuerpo pegado a la cola se mueve con la cola, queda raro. la calidad en general del dibujo es mala, muy pixelada. en lugar de salcar, me gustaría que se pare en 4 patas, pero no se si esto es muy complejo. o que botece." — T8 (S7, S8, S9) y T9.
- L11 (evidencia): T8 commiteado en f8fae73; gate de pie en 89d8f98; pulido de pie en 987cc25.
- L12 (usuario, decisión tras el gate de pie): "Pulir malla de pie y hornear rig".
- L13 (evidencia): T9b commiteado en 2c946cb — rig de pie completo, motor de dos poses, gesto `pararse`, verify-lab s5 OK (36 checks), cobertura parada OK; doc commiteado en 8b46b70.
- L14 (usuario): "vamos con todo. Lo que quiero es que se pare solo cuando el mouse se acerque bastante al zorro, cuando este lejo que bostece y lo siga con la mirada cuando esta a medio camino. y todo el resto si avancemos" — abre S10, S11 y T10–T12.
- L15 (evidencia): T10 + T11 en curso (proximidad del puntero + optimización de peso); T12 (integración al sitio) a continuación.
