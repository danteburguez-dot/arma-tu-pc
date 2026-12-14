# Arma tu PC · Catálogo de componentes y dispositivos · Vinader Computación

App **estática**, **sin build**, **sin CDN**. UI en **español**. Centrada en **Vinader Computación** como vendedor principal. Catálogo de **más de 4.000 productos reales** (componentes de PC + dispositivos y periféricos) de 4 fuentes.
Sitio de **página única con navegación por secciones** (hash routing): Inicio · Armar PC · Catálogo · Ofertas · Vendedores · Gamas · Guía · Fuentes · Contacto · Presupuesto.
Funciona abriendo `index.html` directamente (`file://`) **o** servida por GitHub Pages / cualquier servidor estático.

## Archivos

```
index.html      App shell (carga imagehash.js + app.js; datos.js solo como fallback para file://)
app.js          Lógica: búsqueda difusa, búsqueda por imagen, filtros, compatibilidad, perfiles, vistas
styles.css      Estilos
datos.json      Dataset real (snapshot) — ver meta
datos.js        Fallback generado `window.DATOS = {...}` para file:// (NO editar a mano)
imagehash.js    Huellas visuales (dHash 256-bit + color) para buscar por imagen
SECURITY.md     Controles de seguridad aplicados y reporte de vulnerabilidades
tools/scrape.mjs        Scraper re-ejecutable (Node, sin dependencias)
tools/raw/              Snapshots crudos cacheados (re-ejecución offline)
tools/scrape-report.json Reporte de acceso por fuente + conteos
.nojekyll       GitHub Pages sin Jekyll
README.md       Este archivo
```

## Snapshot de datos

- **Fecha de snapshot:** ver `datos.json → meta.snapshot_date` y la cabecera de la app.
- **Re-ejecutar scraper:** `node tools/scrape.mjs`  (live; cae a cache local en `tools/raw/`)
- **Offline (solo cache):** `node tools/scrape.mjs --offline`
- **Consultas simultáneas de fichas:** `CP_CONCURRENCY=5 node tools/scrape.mjs`

El scraper regenera `datos.json`, `datos.js` y `tools/scrape-report.json`. **Reemplaza cualquier `datos.js` curado anterior.**

## Restricción estricta de datos

Solo **productos reales** de **4 fuentes**; los datos de productos, precios base, vendedores, ofertas y URLs se recogen de esas fuentes.
Si una fuente no se puede alcanzar/renderizar, se **reporta honestamente** y se usa solo lo reachable.
Precio **original + moneda** siempre conservados (`price_raw`, `price`, `currency`).

| # | Fuente | URL | Notas |
|---|--------|-----|-------|
| 1 | ComprasParaguai | https://www.comprasparaguai.com.br/ | Comparador; Informática; US$ + R$; lista vendedores cuando hay ofertas; categorías PC-part; paginación `?page=N`. |
| 2 | Nissei | https://nissei.com/py/ | Magento 2 **GraphQL** `/py/graphql`; componentes de PC **y dispositivos** (monitores, notebooks, periféricos, redes, impresoras, audio, TVs, consolas, UPS…); PYG (+USD toggle en el sitio); **Promociones** (`regular_price>final_price`); vendedor **Nissei**. |
| 3 | Vinader Computación (sitio) | https://vinadercomputacion.com/ | **No es WordPress/WooCommerce**: SPA **React/Vite**; JSON público **`/productos.json`** (1.669 productos reales); `/wp-json/*` devuelve la SPA; vendedor Vinader Computación; PYG. Aporta componentes y dispositivos (notebooks, monitores, periféricos, redes, impresoras, UPS, TVs, tablets, celulares). |
| 4 | Vinader Computación (SPA Render) | https://vinader-computacion.onrender.com/#/ | SPA con **hash router**; catálogo local **`datos.js`** (`PRODUCTOS`); `#/catalogo`, `#/producto/:id`; vendedor Vinader Computación; **Gs (PYG)**. |

### Lo que NO se pudo acceder (honestidad)

Ver `datos.json → meta.sources[*].status` y `tools/scrape-report.json`. Notas conocidas:

- **Fuente 3** es alcanzable y su JSON público se obtiene (**1.669 productos reales**). Aporta **1.193 dispositivos/componentes** (NOTEBOOK, MONITOR, PERIFERICOS, REDES, IMPRESORA, UPS, TELEVISORES, TABLETS, CELULARES, COMPUTADORA); se excluyen solo TONER/TINTAS (consumibles). No es WP/WooCommerce; `/wp-json/wc/v3` y `/wp-json/wc/store/v1` no exponen JSON (devuelven la SPA). Sin ofertas activas (`oferta=false`, `precioAnterior=null`).
- **Fuente 1**: se recorren todas las páginas de las categorías de `CP_CATEGORIES`. Solo se incluyen modelos con **3 o más ofertas**, sin máximo. `offers_count` cuenta ofertas publicadas; `sellers` reúne tiendas distintas. Las copias del mismo modelo se agrupan y el enlace abre la ficha con **más ofertas**. No se recuperan fichas antiguas que dejaron de cumplir el mínimo.
- **Accesorios obvios** (fundas, cables, soportes, trípodes, figuras coleccionables…) se excluyen del catálogo de dispositivos para no mezclarlos con el dispositivo en sí.
- **Tipo de cambio**: **nunca inventado**. Tasa real de **open.er-api.com** (base USD; `https://open.er-api.com/v6/latest/USD`); cache local; si no hay red ni cache, `price_usd_approx=null`. Conversión **aproximada**; el precio original y su moneda se conservan. `price_usd_approx` NO es precio de la fuente.

## Campos por item (`datos.json → items[]`)

`id, name_full, category, brand, gama{line,tier}, vendor, sellers[], source, source_name, product_url, image_url, price_raw, price, currency, price_usd_approx, offer{is_offer,old_price,old_currency,discount_pct,savings,badge,until}|null, compat{…}, compat_status, is_notebook_ram, price_level{c,g}`.

**Categorías:** componentes `cpu, mother, gpu, ram, storage, case, cooler, psu, thermal_paste`; dispositivos `monitor, peripheral, notebook, desktop, audio, printer, network, tablet, tv, console, camera, projector, ups, phone`; `other`. Los Mini PC, Mac mini/iMac y PCs de escritorio se clasifican como `desktop`; maletines y accesorios no aparecen como notebooks. Nomenclatura de la fuente preservada en `name_full`. La portada de **Catálogo** muestra 16 accesos en grilla 4×4 (Notebooks, Computadoras, Monitores, Impresoras, UPS y Energía, Periféricos, Componentes, Redes, Celulares, Tablets, Televisores, Insumos, Fotografía, Audio, Accesorios, Gaming); cada acceso filtra el catálogo y "Ver todos los productos" recupera la vista completa. `sellers[]` guarda solo nombres únicos (la web no usa precios por vendedor). `price_level.c/g` = nivel Barato/Intermedio/Caro por categoría/global.

**Gama** = línea de producto + **tier inferido** `entry/mid/high` (`tier_inferred:true`). **compat_status** = `inferida|parcial|no_verificada`. **"compatibilidad no verificada"** cuando faltan datos; no se oculta.

## Niveles de precio (tercios)

`meta.price_levels`. Comparación en **una moneda** (USD aprox.). **Tertiles** → **Barato / Intermedio / Caro**, **por categoría Y global**. Categoría con **<3 items con precio → `insufficient`**. Cortes reales publicados. No es precio oficial.

## Compatibilidad (app)

Agrupa por tipo. Al elegir piezas, los slots restantes muestran **solo piezas compatibles**; lo dudoso se marca **"compatibilidad no verificada"** en vez de ocultar.

- **Socket** CPU ↔ placa (AM4/AM5/LGA…); **DDR** (DDR4/DDR5…) placa ↔ RAM.
- **Recomendación PSU**: ~(100 base + TDP CPU + TDP GPU) ×1.2, redondeado a 50W, mín. 450W. TDP muchas veces no está en el nombre ⇒ no verificado.
- **Cooler**: socket + **TDP**; **Gabinete**: largo GPU + **formato** (ATX/mATX/ITX) mother ↔ case; **storage** SATA/NVMe.
- **Perfiles:** 🎮 Gamer · 🎨 Diseño 3D · 🎬 Edición de video · 📺 Streaming · 💼 Oficina · 🤖 IA local — **resaltado + orden**, no filtra fuera piezas reales. **No atado a un modelo de CPU específico** (genérico).
- **Presupuesto total** (USD aprox. + original por moneda + # piezas).

## Búsqueda

**Instantánea**, **difusa** (substring + subsecuencia + tolerancia a errores/typos en palabras largas, `Levenshtein`), **ignora ™/®**, sin acentos, **resultados agrupados** por categoría. Tecla **`/`** enfoca. **Alias:** `r7`→ryzen 7, `r5`, `r9`, `i5`→core i5, `i7`, `i9`, `DDR5`, `DDR4`, `RTX`, `RX`, `NVMe`, `M.2`, `SATA`, `AM4`, `AM5`, `LGA1700`, `LGA1851`, `80 Plus`, … **Filtros:** nivel, categoría, vendedor, **solo ofertas**, fuente.

> Precisión: los **números se matchean por coincidencia exacta** (evita falsos positivos tipo `5070` vs `7600X`) y la tolerancia a typos aplica **solo a palabras largas** (evita que `rtx` confunda `atx`). Por eso `rtx 5070` devuelve solo GPUs RTX y `5800x3d` devuelve solo ese CPU.

### Búsqueda por imagen

En la barra de búsqueda se puede **subir una foto** del producto. La huella visual (`dHash` 256-bit + color promedio, precalculada en `imagehash.js`) se compara contra las imágenes reales del catálogo y se ordenan las más parecidas. El **comentario opcional** refina con búsqueda de texto y suma coincidencias. Funciona mejor con la misma foto o ángulos casi idénticos; no usa ningún modelo de visión externo.

## Secciones (páginas)

**Inicio** (portada + búsqueda + estadísticas + ofertas destacadas + categorías) · **Armar PC** (builder compatible por perfiles) · **Catálogo** (búsqueda + filtros agrupados) · **Ofertas** · **Vendedores** · **Gamas** (gamas + niveles Barato/Intermedio/Caro) · **Guía** · **Fuentes** · **Contacto** · **Presupuesto**.

### Presupuesto (después de Contacto)

Hoja editable con los datos de un presupuesto real: Nº, fecha, vendedor, ciudad, dirección, teléfonos, cliente, RUC, forma de pago, ítems (descripción, precio unitario, cantidad), observaciones y total general. En la descripción permite buscar productos del catálogo local y completar el precio de la ficha seleccionada; las conversiones de otras monedas a Gs se indican como aproximadas. El precio unitario sigue siendo editable. Usa el logo y la paleta de Vinader Computación (azul #373C9D, celeste #00A9F0 y amarillo #FFEF00). Calcula cada línea y el total automáticamente, permite **agregar/quitar filas** y **cargar las piezas elegidas en Armar PC**. El botón **Generar PDF** (arriba de la sección) descarga un PDF A4 generado **en el navegador** con `pdf.js`, sin servidor ni librerías externas, con el logo de la marca embebido. También incluye **Imprimir** (hoja de estilos A4). Los datos se guardan solo en `localStorage` del dispositivo. Después de generar el PDF o terminar la impresión, se vacía el presupuesto para el siguiente cliente y se conservan Ciudad, Dirección, teléfonos y Vendedor.

## Seguridad

Controles por capas (ver `SECURITY.md`): **CSP** estricta (`script-src 'self'`, sin `unsafe-inline`), **sin JS inline** (eventos delegados), **escape total de datos** (anti-XSS), **sanitización de URLs** (solo http/https, bloquea `javascript:`), enlaces externos con `rel="noopener noreferrer"`, `referrer: no-referrer` y `X-Content-Type-Options: nosniff`. El dataset se trata como **no confiable** y se escapa/sanitiza todo lo que se inyecta.

## Verificación

```
node --check app.js
node --check datos.js
node --check tools/scrape.mjs
node -e "JSON.parse(require('fs').readFileSync('datos.json','utf8'))"
```

## Publicar (GitHub Pages)

```bash
git init
gh auth status                 # requiere sesión con scope repo
gh repo create arma-tu-pc --public --source=. --remote=origin --push
gh api -X POST repos/{owner}/arma-tu-pc/pages -f 'source[branch]=main' -f 'source[path]=/'
# o: Settings → Pages → Branch main / root
```
`.nojekyll` incluido. Sin secretos. Si `gh` no está autenticado o el push falla, el repo queda listo localmente con instrucciones; **no se inventa URL pública**.

---
Datos reales · snapshot disclosed · nada inventado. Verificá siempre con el vendedor antes de comprar.
