# Zorro 3D facetado papercraft

Retomar el zorro colorado como acento del sitio con un enfoque 3D facetado estilo papercraft: reproducir primero el motor del collie de ram4.dev como laboratorio local (no publicable) y validar con una compuerta temprana si una malla facetada propia del zorro lee como la referencia "Little Fox".

## Specs

- S1: "che, quiero seguir con la idea de el zorro 3d con estilo facetado papercraft." — Retomar la exploración del zorro colorado (`design/zorro-colorado/design.json`) cambiando el enfoque: el zorro SVG papercraft articulado no convenció ("esta muy lejos de la imagen, esta raro").
- S2: "estaba pensando que copiemos el collie que teniamos de ejemplo y una vez que lo reproduzcamos, ver como modificarlo para que parezca un zorro." — Reproducir el motor del collie de ram4.dev como laboratorio local y estudiar qué se reusa para el zorro. El atlas, la malla y el shader del collie son arte de terceros: se copia la técnica; los assets del collie no se publican ni se commitean.
- S3: "ok, dale, veamos a donde nos lleva." — Ejecutar el plan acordado: (1) lab del collie, (2) compuerta de la malla facetada del zorro (vistas frente, 3/4 y perfil) antes de hornear atlas o portar gestos.
- S4: Referencia visual: foto "Little Fox" papercraft (`/tmp/ref-fox.jpg`) — zorro colorado sentado, facetas planas, orejas grandes triangulares con interior marrón oscuro, hocico y mejillas blancas en punta, peto blanco, patas delanteras con medias marrones, cola en bola a un costado con punta blanca, nariz y ojos oscuros. Paleta: `--fox-coat:#f08a2e`, `--fox-deep:#c96a22`, `--fox-gold:#ffb24d`, `--fox-cream:#f7efe1`, `--fox-brown:#824a28`, `--fox-dark:#4a2c1b`.

## Tasks

- T1 — Lab del collie local (S2): reproducir la página del collie con sus assets (atlas de 40 vistas, `collie.bin`, shader) en `.lab/collie/` como artefacto local no publicable; verificar que renderiza y anima. route: writer. commit: none (no publicable).
- T2 — Compuerta del zorro facetado (S1, S3, S4): malla low-poly del zorro sentado (`fox-mesh.mjs`) + rasterizador software propio (`render.mjs`) que renderiza frente, 3/4, perfil y espalda en PNG en `design/zorro-colorado/3d-lab/`. route: writer. commit: pending (si la compuerta pasa).
- T3 — Decisión tras la compuerta (S3): si la malla convence, hornear turnaround (40 vistas) + malla de silueta y portar gestos; si no, ajustar malla o replantear. route: parent. commit: pending.

## Log

- L1 (usuario): "che, quiero seguir con la idea de el zorro 3d con estilo facetado papercraft. Creo que estabamos en un worktree con esta exploración. estaba pensando que copiemos el collie que teniamos de ejemplo y una vez que lo reproduzcamos, ver como modificarlo para que parezca un zorro. lo ves viable o muy costoso o complejo>?"
- L2 (usuario): "ok, dale, veamos a donde nos lleva."
- L3 (hallazgo): el collie de ram4.dev es un rig 2.5D WebGL sin dependencias: atlas de 40 vistas pre-renderizadas (2400×1270, 300×254 por vista, 166 KB), malla de silueta triangulada (`collie.bin`, 55 KB) y shader (~12 KB) que deforma regiones (cabeza, mandíbula, patas, cola), elige vistas por yaw con dither, recolorea con rampas de 9 tonos (tema oscuro/claro) y dibuja pestañeo/bostezo. No incluye el modelo 3D fuente.
- L4 (decisión): copiar la arquitectura del collie, no su arte. El costo real está en la malla facetada del zorro (riesgo estético); de ahí la compuerta T2 antes de hornear el atlas.
