import { Hono } from "hono";
import type { AppEnv } from "./types";

const TEXTOS = [
  "nombres", "apellidos", "identificador", "email", "telefono",
  "direccion", "fecha_ingreso", "fecha_baja", "motivo_baja", "notas",
] as const;

const CAMPOS = ["tipo_id", "persona", ...TEXTOS] as const;

type Valores = Partial<Record<(typeof CAMPOS)[number], string | number | null>>;

// Valida el cuerpo y deja solo las columnas conocidas. Devuelve un mensaje si hay error.
function leer(cuerpo: unknown): Valores | string {
  if (typeof cuerpo !== "object" || cuerpo === null) return "cuerpo inválido";
  const entrada = cuerpo as Record<string, unknown>;
  const v: Valores = {};

  if ("tipo_id" in entrada) {
    if (!Number.isInteger(entrada.tipo_id)) return "tipo_id debe ser un número entero";
    v.tipo_id = entrada.tipo_id as number;
  }
  if ("persona" in entrada) {
    if (entrada.persona !== "natural" && entrada.persona !== "juridica") {
      return "persona debe ser 'natural' o 'juridica'";
    }
    v.persona = entrada.persona;
  }
  for (const campo of TEXTOS) {
    if (!(campo in entrada)) continue;
    const x = entrada[campo];
    if (x !== null && typeof x !== "string") return `${campo} debe ser texto`;
    const texto = x?.trim() || null;
    if (texto && campo.startsWith("fecha_") && !/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
      return `${campo} debe tener formato AAAA-MM-DD`;
    }
    v[campo] = texto;
  }
  if ("nombres" in v && !v.nombres) return "nombres es obligatorio";
  return v;
}

// Traduce las restricciones de la base a errores legibles.
function errorDeBase(e: unknown): string {
  const m = String(e);
  if (m.includes("UNIQUE")) return "ya existe un socio con ese identificador";
  if (m.includes("FOREIGN KEY")) return "tipo de socio inexistente";
  throw e;
}

export const socios = new Hono<AppEnv>();

socios.get("/", async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT s.*, t.nombre AS tipo FROM socios s JOIN tipos_socio t ON t.id = s.tipo_id
     ORDER BY s.apellidos, s.nombres`,
  ).all();
  return c.json(results);
});

socios.post("/", async (c) => {
  const v = leer(await c.req.json().catch(() => null));
  if (typeof v === "string") return c.json({ error: v }, 400);
  if (!v.nombres || !v.tipo_id) return c.json({ error: "nombres y tipo_id son obligatorios" }, 400);

  const columnas = CAMPOS.filter((k) => k in v);
  try {
    const fila = await c.env.DB.prepare(
      `INSERT INTO socios (${columnas.join(", ")}, actualizado_por)
       VALUES (${columnas.map(() => "?").join(", ")}, ?) RETURNING *`,
    )
      .bind(...columnas.map((k) => v[k]), c.get("usuario"))
      .first();
    return c.json(fila, 201);
  } catch (e) {
    return c.json({ error: errorDeBase(e) }, 400);
  }
});

socios.patch("/:id", async (c) => {
  const v = leer(await c.req.json().catch(() => null));
  if (typeof v === "string") return c.json({ error: v }, 400);
  const columnas = CAMPOS.filter((k) => k in v);
  if (columnas.length === 0) return c.json({ error: "nada que actualizar" }, 400);

  try {
    const fila = await c.env.DB.prepare(
      `UPDATE socios SET ${columnas.map((k) => `${k} = ?`).join(", ")},
       actualizado_en = datetime('now'), actualizado_por = ? WHERE id = ? RETURNING *`,
    )
      .bind(...columnas.map((k) => v[k]), c.get("usuario"), c.req.param("id"))
      .first();
    return fila ? c.json(fila) : c.json({ error: "no existe" }, 404);
  } catch (e) {
    return c.json({ error: errorDeBase(e) }, 400);
  }
});
