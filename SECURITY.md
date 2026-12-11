# Seguridad

`Arma tu PC` es una **aplicación 100% estática** (sin backend, sin base de datos, sin autenticación). No envía datos personales a ningún servidor: todo corre en el navegador del visitante. La sección **Presupuesto** guarda los campos del formulario solo en `localStorage` del propio dispositivo y el PDF se genera localmente con `pdf.js`; nada se sube a internet.

Aun así, se aplican controles de seguridad por capas:

## Cabeceras y CSP
En `index.html`:
- **Content-Security-Policy** (meta): `default-src 'self' https: data:` · `script-src 'self'` (sin `unsafe-inline`) · `img-src 'self' https: data:` · `connect-src 'self' https:` · `object-src 'none'` · `form-action 'none'`.
- `referrer: no-referrer` y `X-Content-Type-Options: nosniff`.

> Nota: `frame-ancestors` no se puede fijar vía `<meta>`; requiere cabecera HTTP. GitHub Pages no permite cabeceras personalizadas en sitios estáticos simples. Si querés la CSP completa (incluida `frame-ancestors 'none'` y cabeceras reales), publicá en un host que sí lo permita (Cloudflare Pages / Netlify con archivo `_headers`). HTTPS lo provee GitHub Pages de forma automática.

## Anti-XSS
- Todo dato dinámico (nombres, precios, vendedores, URLs) se **escapa** (`& < > " '`) antes de insertarse en el DOM.
- **Sin JavaScript inline**: no hay `onclick`/`onerror`/`<script>` embebidos; los eventos se delegan con `addEventListener`.
- Las **URLs se sanitizan**: imágenes y enlaces solo aceptan `http(s)` (imágenes también `data:image/`), bloqueando esquemas como `javascript:`.
- El generador de PDF (`pdf.js`) **escapa paréntesis, barras y saltos de línea** de todos los textos antes de escribirlos en el documento; el nombre del archivo descargado también se sanea. Los campos del presupuesto se guardan en `localStorage` y se vuelven a escapar al renderizarse.

## Enlaces externos
- Todos los enlaces a fuentes externas usan `rel="noopener noreferrer"`.

## Datos
- El dataset (`datos.json` / `datos.js`) proviene de scraping de fuentes públicas y se trata como **no confiable** en la app (por eso se escapa y sanitiza todo). No se ejecuta nada que venga del dataset.

## Reporte de vulnerabilidades
Si encontrás un problema de seguridad, abrí un issue en el repositorio indicando: URL/contexto, pasos para reproducir y el impacto esperado. No publiques exploits.
