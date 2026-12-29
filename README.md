# Vive de la edición

Landing de JoeEditor con VSL, casos de éxito, trabajos, página de agenda con filtro de preguntas y panel privado (métricas, contactos, agenda, preguntas). Se publica en Vercel: páginas en `public/`, API en `app.mjs` (función `api/index.mjs`) y datos en Postgres (Neon, conectado desde Vercel).

    npm install
    npm start      # http://localhost:3000 (base de datos local en data/pg, con horas de prueba)
    npm test

- **Preguntas y etiquetas:** `config.mjs`.
- **Contraseña y claves:** `.env` (plantilla en `.env.example`).
- **VSL y casos de éxito:** son archivos de la web. La VSL va en `public/` (MP4 H.264, horizontal) y su ruta en `VSL` de `config.mjs`. Los casos, en `public/casos` (vertical 9:16, con portada .jpg) y en `CASES` de `config.mjs`. Después, volver a publicar.
- **Preguntas del filtro y horas de la agenda:** se cambian desde el panel. Las preguntas de partida están en `config.mjs`.
- **Trabajos y clientes:** textos en `public/index.html`, videos y portadas en `public/trabajos`.
- **Diseño anterior:** copia de los tres archivos en `copia-diseno-anterior`. Para volver a él, cópialos a `public`. Si no lo quieres, borra la carpeta.
- **Marca:** colores al principio de `public/landing.css`. Tipografías Poppins y Playfair Display, con licencia libre.
- **Privacidad:** rellena los datos marcados en amarillo en `public/privacidad.html` antes de publicar.

## Publicar (GitHub + Vercel)

1. Sube esta carpeta a un repositorio de GitHub (mejor **privado**). No subas `.env` ni `node_modules` (ya están en `.gitignore`).
2. En https://vercel.com → *Add New → Project* → importa el repositorio. Vercel lee `vercel.json` solo: no cambies nada y pulsa *Deploy* (el primer despliegue fallará porque aún no hay base de datos; es normal).
3. En el proyecto: *Storage → Create Database → Neon (Postgres)* → conéctala al proyecto. Crea la variable `DATABASE_URL`.
4. Contraseña del panel: funciona con la huella `CLAVE_PANEL` de `config.mjs`. Para cambiarla, añade `ADMIN_PASSWORD` en *Settings → Environment Variables* y vuelve a publicar: esa manda.
5. *Deployments* → en el último, *Redeploy*. Al publicar se crean las tablas y unas horas de prueba (Joe las quita desde el panel, pestaña Agenda).
6. Dominio: *Settings → Domains* → añade el dominio .site y pon en el registrador los registros DNS que indique Vercel.
7. Cada vez que se suba un cambio a GitHub, Vercel publica solo.

Panel: icono del engranaje al pie de la web, o /panel.
Nunca edites ni borres una migración ya aplicada (carpeta `migraciones/`): para cambiar tablas, añade otra con fecha posterior.
