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
- S11: "y todo el resto si avancemos" — avanzar con lo pendiente: optimización de peso de los assets e integración del zorro al sitio (versión grande en el hero primero; la mini queda para después: "Primero vamos por la versión grande., luego vemos la mini").

## Tasks

- T1 — Lab del collie local (S2): hecho. `.lab/collie/` (excluido de git; arte de terceros). route: writer. commit: none.
- T2 — Malla facetada del zorro + compuerta (S1, S3, S4): hecho. commit: b2dfde2, 020c656.
- T3 — Decisión tras la compuerta (S3, S5): hecho. route: parent. commit: none.
- T4 — Atlas 40 vistas + malla proxy (S2, S3, S5): hecho. commit: 9f370cf, da43c5d.
- T5 — Lab WebGL tipo collie (S2, S3): hecho. commit: c41082a.
- T6 — Evaluación en navegador (S3): hecho. Feedback del usuario en L7, L8, L10, L14. route: parent. commit: none.
- T7 — Cola orgánica + rebake (S6): hecho. commit: ba48bb9.
- T8 — Calidad + cola aislada + bostezo (S7, S8, S9): hecho. commit: f8fae73.
- T9 — Pose de pie en 4 patas (S9): hecho. Gate 89d8f98, pulido 987cc25, rig 2c946cb. route: writer. commit: 89d8f98, 987cc25, 2c946cb.
- T10 — Comportamiento por proximidad del puntero (S10): hecho. Zonas con histéresis (cerca 0.40/0.50, lejos 1.25/1.45) y debounce 0.18 s: lejos (d ≥ 1.45, o puntero fuera/blur/touch suelto) → bosteza ~1.2 s tras entrar y cada ~7 s; medio → sigue con la mirada; cerca (d ≤ 0.40) → se para solo y sostiene; arrastre congela zonas; touch/pointerleave/blur; reduced-motion estático; verify-lab s6 (45 checks). route: writer. commit: 5f4915d.
- T11 — Optimización de peso (S11): hecho. Atlases a WebP q82 (alfa sin pérdida): sit 488,774 B + stand 550,140 B = 1.04 MB (−70%); primera carga 581,119 B (solo sentada); pose de pie 656,495 B a demanda; `encode-webp.mjs`. route: writer. commit: 5f4915d.
- T12 — Integración del zorro al sitio (S11): hecho. Guardián en el hero (src/components/FoxGuardian.astro + src/scripts/fox-guardian.js), assets en public/zorro/ (1.24 MB), texto fox.aria ES/EN (sin instrucciones visibles; la ayuda se sacó en L19), _headers /zorro/*, CSP sin hashes nuevos (script externo mismo origen), tests 39/39, build OK, capturas site-*.png. route: writer. commit: 07c76c4.
- T13 — Modo mini (S11): pendiente de decisión. Zorro chico en el pie (paseo/saludo), reusando el engine y los assets ya optimizados. route: parent. commit: pending.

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
- L13 (evidencia): T9b commiteado en 2c946cb; doc commiteado en 8b46b70.
- L14 (usuario): "vamos con todo. Lo que quiero es que se pare solo cuando el mouse se acerque bastante al zorro, cuando este lejo que bostece y lo siga con la mirada cuando esta a medio camino. y todo el resto si avancemos" — abre S10, S11 y T10–T12.
- L15 (evidencia): T10 + T11 commiteados en 5f4915d (proximidad s6 45 checks; WebP 1.04 MB; primera carga 581 KB; pose de pie a demanda 656 KB).
- L16 (usuario): "ok, genial. donde se integraría? Primero vamos por la versión grande., luego vemos la mini" — la integración va al hero (columna derecha del hero-grid en desktop; debajo del copy en mobile); la mini queda para después.
- L17 (evidencia): T12 commiteado en 07c76c4 — guardián en el hero, assets en public/zorro/, tests 39/39 OK, build OK, capturas site-*.png; preview local en :4321.
- L18 (usuario, feedback del hero): "me encata, podríamos ampliar un poco las areas de de interacción son todas muy cerquita." — zonas ampliadas en motor del sitio y del lab: cerca 0.28→0.40 (sale 0.50), lejos 0.85→1.45 (sale 1.25), debounce 0.18 sin cambios; s6 45 ok, npm test 39/39, build OK. commit: 6c1664e.
- L19 (usuario, feedback del hero): "hermoso, quisiera sacar las instrucciones del zorro. ojo cuanod se achica y donde va en mobile. puede que quede raro." — se quitó la línea de ayuda visible (queda aria-label), mobile centrado debajo del copy con clamp(180px,52vw,220px), desktop igual; tests 40/40, build OK, capturas site-*.png. commit: da4e7cf.
