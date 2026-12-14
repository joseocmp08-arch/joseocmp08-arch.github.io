# Prompt para Claude Code: procesar el Tablero de creatividad

Cómo usarlo: abre Claude Code con la misma cuenta de claude.ai con la que abres el tablero, revisa con `/mcp` que esté el conector de artefactos (claude-artifacts), y pega el prompt de abajo.

Requisitos en tu computador: `yt-dlp` y `ffmpeg` instalados, y al menos 1 GB libre.

---

## Prompt (copia desde aquí)

Procesa los links pendientes de mi Tablero de creatividad (artefacto 1ebe5027-1cb6-4019-aa95-6ff22120caf7).

1. Con db_list lee la colección `items` y toma los que tengan type=link y status=pendiente. Antes de empezar revisa que haya al menos 1 GB libre; si no, avísame y para.
2. Trabaja de UNO EN UNO, nunca los bajes todos juntos: descarga el video con yt-dlp (mp4, máximo 720p) a una carpeta temporal, haz los pasos 3 a 5 y BORRA el video descargado de inmediato, antes de pasar al siguiente. Nunca debe haber más de un video en disco. Si la descarga falla (privado, pide login), haz db_write merge con status=error y error=motivo corto, y sigue con el siguiente. No uses mis contraseñas ni cookies.
3. Con ffmpeg crea preview.mp4 (máximo 30 s, 720p, menos de 25 MB) y 4 frames jpg repartidos en el video.
4. Mira los frames y el video y escribe un análisis corto en español: cómo se ve (color, tipografía, capas), cómo se mueve (ritmo, transiciones) y qué copiar o evitar. Solo lo que realmente veas, sin inventar.
5. Sube preview.mp4 y los frames con upload_asset al artefacto, y haz db_write merge en items/<id> con status=listo, previewUrl=/_blob/<id del mp4>, frames=[/_blob/<id>…] y analysis=<tu texto>, usando ifVersion.
6. Los videos descargados son solo para estudio privado: no los republiques ni los uses en mis videos.

Hazlo de 10 en 10 y al final dime cuántos quedaron listos, cuántos fallaron y por qué.
