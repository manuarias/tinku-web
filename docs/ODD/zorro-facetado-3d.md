# Zorro 3D facetado papercraft

Retomar el zorro colorado como acento del sitio con un enfoque 3D facetado estilo papercraft: reproducir primero el motor del collie de ram4.dev como laboratorio local (no publicable) y validar con una compuerta temprana si una malla facetada propia del zorro lee como la referencia "Little Fox".

## Specs

- S1: "che, quiero seguir con la idea de el zorro 3d con estilo facetado papercraft." — Retomar la exploración del zorro colorado (`design/zorro-colorado/design.json`) cambiando el enfoque: el zorro SVG papercraft articulado no convenció ("esta muy lejos de la imagen, esta raro").
- S2: "estaba pensando que copiemos el collie que teniamos de ejemplo y una vez que lo reproduzcamos, ver como modificarlo para que parezca un zorro." — Reproducir el motor del collie de ram4.dev como laboratorio local y estudiar qué se reusa para el zorro. El atlas, la malla y el shader del collie son arte de terceros: se copia la técnica; los assets del collie no se publican ni se commitean.
- S3: "ok, dale, veamos a donde nos lleva." — Ejecutar el plan acordado: lab del collie, compuerta de la malla facetada del zorro, y seguir según lo que muestre la compuerta.
- S4: Referencia visual: foto "Little Fox" papercraft (`/tmp/ref-fox.jpg`) — zorro colorado sentado, facetas planas, orejas grandes triangulares con interior marrón oscuro, hocico y mejillas blancas en punta, peto blanco, patas delanteras con medias marrones, cola en bola a un costado con punta blanca, nariz y ojos oscuros. Paleta: `--fox-coat:#f08a2e`, `--fox-deep:#c96a22`, `--fox-gold:#ffb24d`, `--fox-cream:#f7efe1`, `--fox-brown:#824a28`, `--fox-dark:#4a2c1b`.
- S5: "Pulir la malla y después hornear" — elección del usuario en la compuerta: una ronda de pulido de fidelidad de la malla y recién después hornear el atlas de 40 vistas y portar los gestos.
- S6: "sigo con tema de la cola. Comienza super fina y de golpe tiene como un pompon. debería ser mas organico ese crecimiento, para que parezca mas una cola de zorro" — la cola debe engrosar progresivamente desde la base y fundirse con la punta blanca, como una cola de zorro tupida (sin escalón tubo fino → bola).

## Tasks

- T1 — Lab del collie local (S2): hecho. Reproducción fiel en `.lab/collie/` (excluido de git; arte de terceros, no publicable), verificada con Chrome headless. route: writer. commit: none.
- T2 — Malla facetada del zorro + compuerta (S1, S3, S4): hecho. `design/zorro-colorado/3d-lab/`: malla 3D sentada, rasterizador Node puro con crease pass, 4 vistas + sheet; ronda de pulido aplicada. route: writer. commit: b2dfde2, 020c656.
- T3 — Decisión tras la compuerta (S3, S5): hecho. El usuario eligió pulir la malla y después hornear. route: parent. commit: none.
- T4 — Atlas 40 vistas + malla proxy (S2, S3, S5): hecho. Cola con rabo que rodea la cadera (`9f370cf`); atlas 2880×1525 (637 KB), proxy 2800 v / 5596 tris, cobertura ≥99.28% (media 99.66%). route: writer. commit: 9f370cf, da43c5d.
- T5 — Lab WebGL tipo collie para el zorro (S2, S3): hecho. `fox-lab.html` + `fox-engine.js` (atlas 40 vistas, dither entre frames, marioneta por regiones, parpadeo, gestos idle, tema, reduced-motion) + arnés `verify-lib.mjs`/`verify-lab.mjs` (s1–s4 OK, 25 capturas en `verify/`). route: writer. commit: c41082a.
- T6 — Evaluación en navegador y decisión de integración (S3): pendiente. Revisar animación y gestos en el navegador; decidir ajustes o integración al sitio. route: parent. commit: pending.
- T7 — Cola orgánica + rebake (S6): pendiente. Engrosar la cola progresivamente desde la base y fundirla con la punta blanca (sin escalón al pomo); regenerar vistas, atlas, proxy y cobertura; re-verificar el lab (s1–s4) y ajustar el alto del lab al viewport corto. route: writer. commit: pending.

## Log

- L1 (usuario): "che, quiero seguir con la idea de el zorro 3d con estilo facetado papercraft. Creo que estabamos en un worktree con esta exploración. estaba pensando que copiemos el collie que teniamos de ejemplo y una vez que lo reproduzcamos, ver como modificarlo para que parezca un zorro. lo ves viable o muy costoso o complejo>?"
- L2 (usuario): "ok, dale, veamos a donde nos lleva."
- L3 (hallazgo): el collie de ram4.dev es un rig 2.5D WebGL sin dependencias: atlas de 40 vistas pre-renderizadas, malla de silueta triangulada y shader que deforma regiones, elige vistas por yaw con dither, recolorea con rampas y dibuja pestañeo/bostezo. No incluye el modelo 3D fuente.
- L4 (decisión): copiar la arquitectura del collie, no su arte. El costo real está en la malla facetada del zorro (riesgo estético).
- L5 (usuario, decisión tras la compuerta): "Pulir la malla y después hornear".
- L6 (evidencia): compuerta commiteada en b2dfde2; pulido en 020c656.
- L7 (usuario, feedback de la cola): "te dejo un comment, si no lo hiciste, la cola sale del costdo, esta medio rarito eso." — se agregó rabo naranja que sale del lomo y rodea la cadera (`9f370cf`).
- L8 (usuario, feedback de la cola): "sigo con tema de la cola. Comienza super fina y de golpe tiene como un pompon. debería ser mas organico ese crecimiento, para que parezca mas una cola de zorro" — abre T7 (S6).
- L9 (evidencia): T5 commiteado en c41082a (fox-lab.html + fox-engine.js + arnés verify-lab: s1–s4 OK, consola limpia). T4 commiteado en 9f370cf y da43c5d. En curso T7 (cola orgánica + rebake + re-verificación del lab).
