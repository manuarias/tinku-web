# Zorro 3D facetado papercraft

Retomar el zorro colorado como acento del sitio con un enfoque 3D facetado estilo papercraft: reproducir primero el motor del collie de ram4.dev como laboratorio local (no publicable) y validar con una compuerta temprana si una malla facetada propia del zorro lee como la referencia "Little Fox".

## Specs

- S1: "che, quiero seguir con la idea de el zorro 3d con estilo facetado papercraft." — Retomar la exploración del zorro colorado (`design/zorro-colorado/design.json`) cambiando el enfoque: el zorro SVG papercraft articulado no convenció ("esta muy lejos de la imagen, esta raro").
- S2: "estaba pensando que copiemos el collie que teniamos de ejemplo y una vez que lo reproduzcamos, ver como modificarlo para que parezca un zorro." — Reproducir el motor del collie de ram4.dev como laboratorio local y estudiar qué se reusa para el zorro. El atlas, la malla y el shader del collie son arte de terceros: se copia la técnica; los assets del collie no se publican ni se commitean.
- S3: "ok, dale, veamos a donde nos lleva." — Ejecutar el plan acordado: lab del collie, compuerta de la malla facetada del zorro, y seguir según lo que muestre la compuerta.
- S4: Referencia visual: foto "Little Fox" papercraft (`/tmp/ref-fox.jpg`) — zorro colorado sentado, facetas planas, orejas grandes triangulares con interior marrón oscuro, hocico y mejillas blancas en punta, peto blanco, patas delanteras con medias marrones, cola tupida con punta blanca, nariz y ojos oscuros. Paleta: `--fox-coat:#f08a2e`, `--fox-deep:#c96a22`, `--fox-gold:#ffb24d`, `--fox-cream:#f7efe1`, `--fox-brown:#824a28`, `--fox-dark:#4a2c1b`.
- S5: "Pulir la malla y después hornear" — elección del usuario en la compuerta: pulir la malla y recién después hornear el atlas de 40 vistas y portar los gestos.
- S6: "sigo con tema de la cola. Comienza super fina y de golpe tiene como un pompon. debería ser mas organico ese crecimiento, para que parezca mas una cola de zorro" — la cola engrosa progresivamente desde la base y se funde con la punta blanca.
- S7: "el lado del cuerpo pegado a la cola se mueve con la cola, queda raro." — la deformación de la cola no debe arrastrar la cadera/cuerpo.
- S8: "la calidad en general del dibujo es mala, muy pixelada." — subir la resolución del atlas y muestrear suave (sin pixelado).
- S9: "en lugar de salcar, me gustaría que se pare en 4 patas, pero no se si esto es muy complejo. o que botece." — reemplazar el salto por bostezo y pararse en 4 patas.

## Tasks

- T1 — Lab del collie local (S2): hecho. Reproducción fiel en `.lab/collie/` (excluido de git; arte de terceros, no publicable). route: writer. commit: none.
- T2 — Malla facetada del zorro + compuerta (S1, S3, S4): hecho. commit: b2dfde2, 020c656.
- T3 — Decisión tras la compuerta (S3, S5): hecho. Pulir la malla y después hornear. route: parent. commit: none.
- T4 — Atlas 40 vistas + malla proxy (S2, S3, S5): hecho. commit: 9f370cf, da43c5d.
- T5 — Lab WebGL tipo collie (S2, S3): hecho. commit: c41082a.
- T6 — Evaluación en navegador e integración al sitio (S3): pendiente. Decidir integración al sitio, optimización de peso (WebP/paleta) y a11y. route: parent. commit: pending.
- T7 — Cola orgánica + rebake (S6): hecho. commit: ba48bb9.
- T8 — Calidad + cola aislada + bostezo (S7, S8, S9): hecho. Pesos por vértice (8 canales), atlas 2× (720×610, 5760×3050, 1.61 MB) LINEAR sin pixelado, bostezo con mandíbula articulada + boca pintada, reemplaza el salto. commit: f8fae73.
- T9 — Pose de pie en 4 patas (S9): hecho. Gate `89d8f98` (malla parada 326 v / 541 t), pulido `987cc25` (364 v / 607 t: cola tupida, torso 10×7, cuello con nuca, peto V), rig `2c946cb`: atlas de pie 40 vistas 2× (5760×3050, 1.76 MB, escala 430, offset [0, 0.618558, −0.1495]), proxy de pie 3266 v / 6524 t (recall ≥99.71%, IoU ≥81.9%), rig por pose en JSON, motor de dos poses con disolución dithered y gesto `pararse` (bob → dissolve → ~8.2 s de pie con sub-gestos → vuelve a sentarse); verify-lab s5 (36 checks) y s1–s4 OK. route: writer. commit: 89d8f98, 987cc25, 2c946cb.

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
- L12 (usuario, decisión tras el gate de pie): "Pulir malla de pie y hornear rig" — pulir la malla parada y después hornear el 2º atlas + transición.
- L13 (evidencia): T9b commiteado en 2c946cb — rig de pie completo, motor de dos poses, gesto `pararse`, verify-lab s5 OK (36 checks), cobertura parada OK.
