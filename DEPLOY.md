# Publicar la web oficial

La app es un servidor Node sin dependencias (`server.mjs`) con base de datos SQLite en `data/history.db`.

## Variables de entorno

| Variable | Uso |
| --- | --- |
| `PORT` | Puerto del servidor (por defecto 3000). |
| `HOST` | Interfaz de escucha (por defecto 0.0.0.0). |
| `ADMIN_USER` / `ADMIN_PASSWORD` | Administrador inicial. Si no se indican, se genera una contraseña aleatoria y se muestra en el log. |
| `SECURE_COOKIES=1` | Cookie de sesión solo por HTTPS (se activa sola detrás de un proxy HTTPS). |
| `DATA_DIR` | Carpeta donde vive `history.db` (por defecto `./data`). En la nube, apuntala al disco persistente montado. |

> Con el servidor desplegado y `DATA_DIR` en un disco persistente del hosting, usuarios e historial quedan guardados **en la nube**, no en esta PC.

## Opciones de hosting

### Render / Railway (rápido)
1. Subí el repositorio (ya está en GitHub) y creá un **Web Service** con el `Dockerfile`.
2. Agregá un **disco persistente** montado en `/app/data` (guarda usuarios e historial).
3. Definí `ADMIN_USER` y `ADMIN_PASSWORD`.
4. Copiá la URL pública y, si querés, conectá tu dominio desde el panel.

### VPS propio (control total)
```bash
git clone https://github.com/danteburguez-dot/arma-tu-pc.git
cd arma-tu-pc
docker build -t arma-tu-pc .
docker run -d --name arma -p 3000:3000 -v $PWD/data:/app/data \
  -e ADMIN_USER=admin -e ADMIN_PASSWORD='tu-clave-fuerte' arma-tu-pc
```
Después poné Nginx o Caddy delante con HTTPS (Caddy es lo más simple):
```
arma.tudominio.com {
  reverse_proxy localhost:3000
}
```

## Dominio y HTTPS
- Comprá el dominio (por ejemplo `vinadercomputacion.com.py`) y apuntá un registro `A`/`CNAME` al hosting.
- Con Caddy, Render o Railway el certificado HTTPS es automático.

## Usuarios
- El administrador puede crear usuarios: `POST /api/users` con `{"username":"carlos","password":"clave123"}` (requiere sesión de admin).
- Todos los usuarios autenticados ven y modifican el mismo historial.

## Copias de seguridad
La base completa está en `data/history.db`. Copiá ese archivo periódicamente:
```powershell
Copy-Item data/history.db "backup-history-$(Get-Date -Format yyyyMMdd).db"
```
En hosting, usá el panel del disco o un cron con `sqlite3 data/history.db ".backup '/ruta/backup.db'"`.
