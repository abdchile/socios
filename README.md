# Socios

CRM de socios para asociaciones gremiales, corporaciones y otras organizaciones.
Corre en Cloudflare Workers y guarda los datos en D1 (SQLite), en tu propia cuenta.

Estado: versión inicial. Permite registrar, listar y (por API) actualizar socios.

## Los datos no van en este repositorio

El repositorio es público. Tus socios viven en tu base D1, y tu configuración en
`wrangler.toml`, que git ignora. No subas datos reales en commits, issues ni pull
requests; para ejemplos usa datos inventados.

## Probar en tu computador

Necesitas Node.js 22 o superior.

```sh
npm install
cp wrangler.example.toml wrangler.toml
cp .dev.vars.example .dev.vars
npm run db:migrate:local
npx wrangler d1 execute DB --local --file ejemplos/datos-ficticios.sql   # opcional
npm run dev
```

Abre http://localhost:8787.

## Publicar en tu cuenta de Cloudflare

1. `npx wrangler d1 create socios` y copia el `database_id` en `wrangler.toml`.
2. En Zero Trust, crea una aplicación de Access para tu dominio, con una política
   que admita solo a quienes administran el registro.
3. Completa `routes`, `ORG_NOMBRE`, `ACCESS_TEAM_DOMAIN` y `ACCESS_AUD` en `wrangler.toml`.
4. `npm run db:migrate:remote && npm run deploy`

Sin Access configurado la API rechaza todas las peticiones. Toda persona que
Access admita puede ver y editar el registro (todavía no hay roles).

## Tipos de socio

Cada asociación define los suyos en la tabla `tipos_socio`, indicando si pagan
cuota y si tienen voz y voto. La instalación parte con un tipo llamado "Socio".

## API

| Método | Ruta | Uso |
|---|---|---|
| GET | `/v1/yo` | Usuario y nombre de la organización |
| GET | `/v1/tipos` | Tipos de socio |
| GET | `/v1/socios` | Lista de socios |
| POST | `/v1/socios` | Crear (`nombres` y `tipo_id` obligatorios) |
| PATCH | `/v1/socios/:id` | Actualizar; para dar de baja, `fecha_baja` y `motivo_baja` |

## Contribuir

Las mejoras son bienvenidas vía pull request. Antes de enviarlo: `npm run typecheck`.

## Licencia

[AGPL-3.0](LICENSE). Si ofreces una versión modificada como servicio web, debes
publicar tus cambios.
