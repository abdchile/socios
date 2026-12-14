import { Hono } from "hono";
import { autenticar, autorizar } from "./auth";
import { socios } from "./socios";
import type { AppEnv } from "./types";

const app = new Hono<AppEnv>();

app.use("*", autenticar);
app.use("/v1/*", autorizar);
app.use("/v1/*", async (c, next) => {
  await next();
  c.header("Cache-Control", "no-store");
});

// Las escrituras exigen JSON: así un formulario de otro sitio no puede usar la
// cookie de Access del usuario para modificar datos.
app.use("/v1/*", async (c, next) => {
  if (c.req.method !== "GET" && !c.req.header("Content-Type")?.startsWith("application/json")) {
    return c.json({ error: "se requiere Content-Type: application/json" }, 415);
  }
  return next();
});

app.get("/v1/yo", async (c) => {
  const { results } = await c.env.DB.prepare("SELECT email, nombre FROM usuarios ORDER BY email").all();
  return c.json({
    usuario: c.get("usuario").toLowerCase(),
    organizacion: c.env.ORG_NOMBRE ?? "Socios",
    prefijo: c.env.PREFIJO_TELEFONO ?? "",
    usuarios: results,
  });
});

app.get("/v1/tipos", async (c) => {
  const { results } = await c.env.DB.prepare("SELECT * FROM tipos_socio ORDER BY id").all();
  return c.json(results);
});

app.route("/v1/socios", socios);

export default app;
