# Zorro 3D facetado papercraft

Retomar el zorro colorado como acento del sitio con un enfoque 3D facetado estilo papercraft: reproducir primero el motor del collie de ram4.dev como laboratorio local (no publicable) y validar con una compuerta temprana si una malla facetada propia del zorro lee como la referencia "Little Fox".

## Specs

- S1: "che, quiero seguir con la idea de el zorro 3d con estilo facetado papercraft." — Retomar la exploración del zorro colorado (`design/zorro-colorado/design.json`) cambiando el enfoque: el zorro SVG papercraft articulado no convenció ("esta muy lejos de la imagen, esta raro").
- S2: "estaba pensando que copiemos el collie que teniamos de ejemplo y una vez que lo reproduzcamos, ver como modificarlo para que parezca un zorro." — Reproducir el motor del collie de ram4.dev como laboratorio local y estudiar qué se reusa para el zorro. El atlas, la malla y el shader del collie son arte de terceros: se copia la técnica; los assets del collie no se publican ni se commitean.
- S3: "ok, dale, veamos a donde nos lleva." — Ejecutar el plan acordado: lab del collie, compuerta de la malla facetada del zorro, y seguir según lo que muestre la compuerta.
- S4: Referencia visual: foto "Little Fox" papercraft (`/tmp/ref-fox.jpg`) — zorro colorado sentado, facetas planas, orejas grandes triangulares con interior marrón oscuro, hocico y mejillas blancas en punta, peto blanco, patas delanteras con medias marrones, cola en bola a un costado con punta blanca, nariz y ojos oscuros. Paleta: `--fox-coat:#f08a2e`, `--fox-deep:#c96a22`, `--fox-gold:#ffb24d`, `--fox-cream:#f7efe1`, `--fox-brown:#824a28`, `--fox-dark:#4a2c1b`.
- S5: "Pulir la malla y después hornear" — elección del usuario en la compuerta: una ronda de pulido de fidelidad de la malla (orejas con interior marrón, ojos/hocico, perfil, facetas de cuerpo, cola visible de costado) y recién después hornear el atlas de 40 vistas y portar los gestos.

## Tasks

- T1 — Lab del collie local (S2): hecho. Reproducción fiel en `.lab/collie/` (excluido de git; arte de terceros, no publicable), verificada con Chrome headless (animación + rampas oscuro/claro). route: writer. commit: none.
- T2 — Malla facetada del zorro + compuerta (S1, S3, S4): hecho. `design/zorro-colorado/3d-lab/`: malla 3D sentada (247 vértices / 423 triángulos), rasterizador Node puro con crease pass, renders frente/3-4/perfil/espalda + sheet; ronda de pulido aplicada (orejas tetraédricas con panel interior marrón, cabeza en 5 anillos, ojos hexagonales, hocico protruido, cuerpo en 7 anillos, cola lateral visible en perfil). route: writer. commit: b2dfde2, 020c656.
- T3 — Decisión tras la compuerta (S3, S5): hecho. El usuario eligió pulir la malla y después hornear. route: parent. commit: none.
- T4 — Hornear atlas 40 vistas + malla proxy (S2, S3, S5): renderizar 40 vistas yaw del zorro (fondo transparente, luz relativa a cámara, proyección del lookup del collie: q=p*440, elevación 8°, ventana 840×712 q-units, grilla 8×5, PNG), metadata JSON y malla proxy 3D (grilla con z) que cubra el volumen en 360° con chequeo de cobertura; hoja de verificación. route: writer. commit: pending.
- T5 — Lab WebGL tipo collie para el zorro (S2, S3): `fox-lab.html` + engine JS con atlas, selección de frame por yaw, deformación por regiones (cabeza/cuello, orejas, ojos/parpadeo, hocico, patas delanteras/dar la pata, cola en bola, respiración), gestos idle, arrastre/teclado/click y tema claro/oscuro; verificación con Chrome headless. route: writer. commit: pending.
- T6 — Evaluación en navegador y decisión de integración (S3): revisar animación y gestos, decidir ajustes o integración al sitio. route: parent. commit: pending.

## Log

- L1 (usuario): "che, quiero seguir con la idea de el zorro 3d con estilo facetado papercraft. Creo que estabamos en un worktree con esta exploración. estaba pensando que copiemos el collie que teniamos de ejemplo y una vez que lo reproduzcamos, ver como modificarlo para que parezca un zorro. lo ves viable o muy costoso o complejo>?"
- L2 (usuario): "ok, dale, veamos a donde nos lleva."
- L3 (hallazgo): el collie de ram4.dev es un rig 2.5D WebGL sin dependencias: atlas de 40 vistas pre-renderizadas (2400×1270, 300×254 por vista, 166 KB), malla de silueta triangulada (`collie.bin`, 55 KB) y shader (~12 KB) que deforma regiones (cabeza, mandíbula, patas, cola), elige vistas por yaw con dither, recolorea con rampas de 9 tonos (tema oscuro/claro) y dibuja pestañeo/bostezo. No incluye el modelo 3D fuente.
- L4 (decisión): copiar la arquitectura del collie, no su arte. El costo real está en la malla facetada del zorro (riesgo estético); de ahí la compuerta T2 antes de hornear el atlas.
- L5 (usuario, decisión tras la compuerta): "Pulir la malla y después hornear".
- L6 (evidencia): compuerta commiteada en b2dfde2; ronda de pulido commiteada en 020c656 (247 v / 423 tris, orejas con panel interior marrón, ojos hexagonales, hocico protruido, perfil con cola visible, crease pass >16°).
- L7 (evidencia): T4 en curso — horneado de atlas 40 vistas + malla proxy en `design/zorro-colorado/3d-lab/`.
