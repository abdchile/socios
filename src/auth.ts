import type { MiddlewareHandler } from "hono";
import { createRemoteJWKSet, jwtVerify } from "jose";
import type { AppEnv } from "./types";

// Cache de las llaves públicas de Access, por dominio de equipo.
const jwks = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

const LOCALES = new Set(["localhost", "127.0.0.1"]);

// Todo pasa por Cloudflare Access y el Worker valida además el JWT, para que una
// ruta mal configurada no deje los datos abiertos. Sin configuración rechaza
// todo (falla cerrada). Quién puede entrar lo decide la política de Access.
export const autenticar: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.env.DEV_SIN_ACCESS === "1" && LOCALES.has(new URL(c.req.url).hostname)) {
    c.set("usuario", "dev@localhost");
    c.set("sinAccess", true);
    return next();
  }
  const { ACCESS_TEAM_DOMAIN: team, ACCESS_AUD: aud } = c.env;
  if (!team || !aud) return c.json({ error: "Access no configurado" }, 503);

  const token = c.req.header("Cf-Access-Jwt-Assertion");
  if (!token) return c.json({ error: "no autenticado" }, 403);

  let keys = jwks.get(team);
  if (!keys) {
    keys = createRemoteJWKSet(new URL(`https://${team}/cdn-cgi/access/certs`));
    jwks.set(team, keys);
  }
  try {
    const { payload } = await jwtVerify(token, keys, {
      issuer: `https://${team}`,
      audience: aud,
    });
    const usuario = (payload.email ?? payload.common_name) as string | undefined;
    if (!usuario) return c.json({ error: "token sin identidad" }, 403);
    c.set("usuario", usuario);
  } catch {
    return c.json({ error: "token inválido" }, 403);
  }
  return next();
};

// Además de pasar por Access, el correo debe estar en la tabla `usuarios`: un
// error en la política de Access no basta para ver los datos.
export const autorizar: MiddlewareHandler<AppEnv> = async (c, next) => {
  const usuario = c.get("usuario");
  if (c.get("sinAccess")) return next(); // desarrollo en local
  const fila = await c.env.DB.prepare("SELECT 1 FROM usuarios WHERE email = ?")
    .bind(usuario.toLowerCase())
    .first();
  if (!fila) return c.json({ error: `${usuario} no tiene permiso en esta app` }, 403);
  return next();
};
