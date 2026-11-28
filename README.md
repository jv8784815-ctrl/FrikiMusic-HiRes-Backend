# FrikiMusic Hi-Res Backend

Backend multi-fuente FLAC para FrikiMusic. Está adaptado como addon independiente y usa entrega **directa**: el backend resuelve el stream y devuelve la URL HTTPS del proveedor; FrikiMusic Media3 reproduce esa URL sin retransmitir el audio a través de este servicio.

## Funciones

- Manifest compatible con el gestor de addons Android existente.
- Búsqueda multi-fuente por título/artista.
- Resolución y failover entre proveedores de audio.
- Metadatos del formato disponible (codec, sample rate, bit depth cuando el upstream los ofrece).
- Endpoints versionados `/api/v1/...` y rutas antiguas conservadas por compatibilidad.
- `/healthz` ligero para Render; `/health` realiza comprobaciones de proveedores externos.

La disponibilidad y la calidad dependen de cada upstream. No todas las pistas son Hi-Res; nunca se debe mostrar una calidad superior a la que realmente entrega el proveedor.

## API

| Método | Ruta | Uso |
|---|---|---|
| GET | `/manifest.json` | Manifest del addon (también `/api/v1/addon/manifest`) |
| GET | `/healthz` | Health check local y rápido para Render |
| GET | `/health` | Diagnóstico de proveedores externos (puede tardar) |
| GET | `/search?q=ARTISTA%20TEMA&quality=lossless` | Buscar pistas (también `/api/v1/search`) |
| GET | `/stream/{id}?quality=lossless` | Resolver URL directa (también `/api/v1/stream/{id}`) |

`/stream/{id}` devuelve metadatos y `url` HTTPS del proveedor, además de `delivery: "direct"`. No descarga ni transmite el cuerpo del audio.

## Ejecutar localmente

Requiere Node.js 20 o superior.

```bash
npm install
npm start
```

Prueba:

```text
http://localhost:8787/healthz
http://localhost:8787/manifest.json
http://localhost:8787/search?q=Daft%20Punk%20Get%20Lucky&quality=lossless
```

## Pruebas

```bash
npm test
npm run test:contract
```

`npm test` verifica las rutas y el manifest sin depender de proveedores externos. `test:contract` consulta upstreams reales y puede fallar si una fuente externa está caída, cambió su API o limita las solicitudes; ese fallo no demuestra por sí solo un error del servidor.

## Despliegue en Render Free

El repositorio incluye `render.yaml` como Blueprint:

- Runtime: Node 20
- Plan: Free
- Región: Oregon
- Build: `npm install --omit=dev`
- Start: `npm start`
- Health check: `/healthz`

Pasos:

1. Sube el contenido de esta carpeta a un repositorio GitHub propio, por ejemplo `FrikiMusic-HiRes-Backend`.
2. En Render selecciona **New → Blueprint** y conecta el repositorio; Render leerá `render.yaml`. También puedes crear un Web Service con los comandos anteriores.
3. Despliega y abre `https://TU-SERVICIO.onrender.com/healthz`.
4. Comprueba `https://TU-SERVICIO.onrender.com/manifest.json`.
5. Agrega la raíz del servicio en Ajustes → Addons de FrikiMusic, o publica esa URL en `FrikiMusic-Addons/registry/index.json` cuando esté disponible públicamente.

El slug `frikimusic-hires.onrender.com` del registro comunitario es el nombre objetivo sugerido, no una URL ya desplegada. Si Render asigna otro subdominio, actualiza `baseUrl` en el registro antes de publicar.

## Limitaciones de Render Free

Render indica que los Web Services gratuitos se suspenden tras 15 minutos sin tráfico, tardan alrededor de un minuto en despertar, pueden reiniciarse y usan filesystem efímero. El límite de horas gratuitas es por workspace. Por eso este backend no guarda estado persistente localmente y el health check no debe hacer llamadas a todos los proveedores. El primer request después de dormir puede tardar y Android debe tolerar timeout/reintentos y conservar el fallback del reproductor.

## Seguridad y cumplimiento

- No coloques claves privadas ni credenciales de proveedores en el repositorio.
- Usa únicamente contenido y APIs cuyo acceso esté permitido y respeta los términos de cada upstream.
- Las URLs de audio pueden expirar; vuelve a resolverlas cuando fallen.
- El servicio es público. No debe aceptar uploads ni guardar datos de usuarios.
- No se debe usar el backend para eludir DRM, controles de acceso o restricciones de proveedores.
