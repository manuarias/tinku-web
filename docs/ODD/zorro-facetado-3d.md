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
- S9: "en lugar de salcar, me gustaría que se pare en 4 patas, pero no se si esto es muy complejo. o que botece." — reemplazar el salto por bostezo; pararse en 4 patas queda como evaluación aparte.

## Tasks

- T1 — Lab del collie local (S2): hecho. Reproducción fiel en `.lab/collie/` (excluido de git; arte de terceros, no publicable). route: writer. commit: none.
- T2 — Malla facetada del zorro + compuerta (S1, S3, S4): hecho. `design/zorro-colorado/3d-lab/`: malla 3D sentada, rasterizador Node puro con crease pass, 4 vistas + sheet; pulido aplicado. route: writer. commit: b2dfde2, 020c656.
- T3 — Decisión tras la compuerta (S3, S5): hecho. Pulir la malla y después hornear. route: parent. commit: none.
- T4 — Atlas 40 vistas + malla proxy (S2, S3, S5): hecho. commit: 9f370cf, da43c5d.
- T5 — Lab WebGL tipo collie (S2, S3): hecho. `fox-lab.html` + `fox-engine.js` + arnés `verify-lab.mjs`. commit: c41082a.
- T6 — Evaluación en navegador (S3): en curso. Feedback del usuario: cola arrastra el cuerpo (S7), pixelado (S8), reemplazar salto por bostezo y evaluar pararse en 4 patas (S9). route: parent. commit: none.
- T7 — Cola orgánica + rebake (S6): hecho. Cola continua de 10 anillos (r 0.026→0.120) + punta teardrop blanca; rebake de vistas, atlas, proxy; cobertura ≥99.32%; s1–s4 OK. commit: ba48bb9.
- T8 — Calidad + cola aislada + bostezo (S7, S8, S9): pendiente. (a) aislar la deformación de la cola (peso por vértice de la cola, sin mover cadera/cuerpo); (b) atlas 2× (720×610 por frame, 8×5) con muestreo LINEAR y sin pixelado; (c) bostezo: mandíbula inferior articulada + interior de boca pintado en fragment shader, reemplaza el salto en clic/Enter y en los gestos idle. route: writer. commit: pending.
- T9 — Pararse en 4 patas (S9): pendiente de decisión. Requiere malla de zorro parado + segundo atlas (40 vistas) + transición de pose en el engine; evaluar costo/beneficio. route: parent. commit: pending.

## Log

- L1 (usuario): "che, quiero seguir con la idea de el zorro 3d con estilo facetado papercraft. Creo que estabamos en un worktree con esta exploración. estaba pensando que copiemos el collie que teniamos de ejemplo y una vez que lo reproduzcamos, ver como modificarlo para que parezca un zorro. lo ves viable o muy costoso o complejo>?"
- L2 (usuario): "ok, dale, veamos a donde nos lleva."
- L3 (hallazgo): el collie de ram4.dev es un rig 2.5D WebGL sin dependencias: atlas de 40 vistas pre-renderizadas, malla de silueta triangulada y shader que deforma regiones, elige vistas por yaw con dither, recolorea con rampas y dibuja pestañeo/bostezo. No incluye el modelo 3D fuente.
- L4 (decisión): copiar la arquitectura del collie, no su arte. El costo real está en la malla facetada del zorro (riesgo estético).
- L5 (usuario, decisión tras la compuerta): "Pulir la malla y después hornear".
- L6 (evidencia): compuerta commiteada en b2dfde2; pulido en 020c656.
- L7 (usuario, feedback de la cola): "te dejo un comment, si no lo hiciste, la cola sale del costdo, esta medio rarito eso." — rabo naranja que sale del lomo y rodea la cadera (`9f370cf`).
- L8 (usuario, feedback de la cola): "sigo con tema de la cola. Comienza super fina y de golpe tiene como un pompon. debería ser mas organico ese crecimiento, para que parezca mas una cola de zorro" — abre T7 (S6).
- L9 (evidencia): T5 commiteado en c41082a; T4 en 9f370cf y da43c5d; T7 commiteado en ba48bb9 (cola continua + rebake + re-verify s1–s4 OK).
- L10 (usuario, feedback del lab): "ok mucho mejor. el lado del cuerpo pegado a la cola se mueve con la cola, queda raro. la calidad en general del dibujo es mala, muy pixelada. en lugar de salcar, me gustaría que se pare en 4 patas, pero no se si esto es muy complejo. o que botece." — abre T8 (S7, S8, S9) y deja T9 (pararse en 4 patas) para evaluar.
- L11 (evidencia): doc actualizado; T8 en curso.
