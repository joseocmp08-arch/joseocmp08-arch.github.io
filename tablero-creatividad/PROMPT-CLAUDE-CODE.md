# Prompt para Claude Code: "analiza tablero"

Cómo usarlo (una sola vez):
1. Abre Claude Code con la misma cuenta de claude.ai con la que abres el tablero.
2. Escribe `/mcp` y confirma que aparece el conector de artefactos (claude-artifacts).
3. Ten instalados `yt-dlp` y `ffmpeg`.
4. Pega el prompt de abajo. Después solo escribes: `analiza todos` o `analiza 2.5D Tecno`.

---

## Prompt (copia desde aquí)

Guarda estas instrucciones en tu CLAUDE.md para recordarlas siempre.

Tengo un Tablero de creatividad en un artefacto de Claude (slug 1ebe5027-1cb6-4019-aa95-6ff22120caf7). Guarda mis referencias en la colección `items` (campos: styleId, type, url, note, status, created) y mis estilos son: match-cut, 2-5d-tecno, apple, vox, además de los que haya en la colección `styles`.

Cuando yo escriba "analiza todos" o "analiza <estilo>" (por ejemplo "analiza 2.5D Tecno"), haz esto:

1. Con db_list lee `items` y toma los links nuevos: type=link y status=pendiente. Si pedí un estilo, solo los de ese styleId. Ordénalos del más nuevo al más viejo y toma máximo 5 por vez. Si quedan más, dime cuántos faltan y espera a que yo diga "sigue".
2. Antes de empezar revisa que haya al menos 1 GB libre y que existan yt-dlp y ffmpeg; si no, avísame y para.
3. Procésalos de UNO EN UNO: descarga el video con yt-dlp (mp4, máximo 720p) a una carpeta temporal, haz el estudio y BORRA el video descargado antes de pasar al siguiente. Nunca más de un video en disco. Si falla (privado, pide login), marca status=error con error=motivo corto en ese item y sigue. No uses mis contraseñas ni cookies.
4. Estudia cada video: con ffmpeg saca 4 frames y un preview.mp4 (máximo 30 s, 720p, menos de 25 MB). Mira los frames y escribe un análisis corto en español: cómo se ve (color, tipografía, capas), cómo se mueve (ritmo, transiciones) y qué copiar o evitar. Solo lo que realmente veas, sin inventar.
5. Sube preview.mp4 y los frames con upload_asset al artefacto y haz db_write merge en items/<id> con status=listo, previewUrl=/_blob/<id del mp4>, frames=[/_blob/<id>…] y analysis=<tu texto>, usando ifVersion. Así lo veo en el tablero.
6. Al terminar la tanda, dame en el chat un resumen del estilo: qué se repite en estos videos, qué los hace funcionar y qué regla práctica sacamos para editar en ese estilo.
7. Si además te pido hacer un video o un guion "en este estilo", úsalo con lo que aprendiste. Debe ser original: no copies material, clips, personajes ni textos de los videos que estudiaste.

Los videos descargados son solo para estudio privado: no los republiques. Al final dime cuántos quedaron listos, cuántos fallaron y por qué.
