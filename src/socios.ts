import { Hono } from "hono";
import type { AppEnv } from "./types";

const TEXTOS = [
  "nombres", "apellidos", "identificador", "email", "telefono",
  "direccion", "fecha_ingreso", "fecha_baja", "motivo_baja", "notas",
  "contacto", "asignado_a", "cuota_desde",
] as const;

const ENTEROS = ["tipo_id", "numero", "cuota_acordada"] as const;
const CAMPOS = [...ENTEROS, "persona", "estado", ...TEXTOS] as const;

// Los registros antiguos a veces solo conservan el año o el mes: no se inventan días.
const FECHA_PARCIAL = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/;
const MES = /^\d{4}-(0[1-9]|1[0-2])$/;

const CANALES = ["telefono", "whatsapp", "correo", "en_persona", "otro"];

type Valores = Partial<Record<(typeof CAMPOS)[number], string | number | null>>;

// Valida el cuerpo y deja solo las columnas conocidas. Devuelve un mensaje si hay error.
function leer(cuerpo: unknown): Valores | string {
  if (typeof cuerpo !== "object" || cuerpo === null) return "cuerpo inválido";
  const entrada = cuerpo as Record<string, unknown>;
  const v: Valores = {};

  for (const campo of ENTEROS) {
    if (!(campo in entrada)) continue;
    const x = entrada[campo];
    if (x === null && campo !== "tipo_id") v[campo] = null;
    else if (Number.isInteger(x) && (x as number) >= 0) v[campo] = x as number;
    else return `${campo} debe ser un número entero`;
  }
  if ("estado" in entrada) {
    if (!["vigente", "por_confirmar", "baja"].includes(entrada.estado as string)) {
      return "estado inválido";
    }
    v.estado = entrada.estado as string;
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
    if (texto && campo.startsWith("fecha_") && !FECHA_PARCIAL.test(texto)) {
      return `${campo} debe ser AAAA, AAAA-MM o AAAA-MM-DD`;
    }
    if (texto && campo === "cuota_desde" && !MES.test(texto)) return "cuota_desde debe ser AAAA-MM";
    v[campo] = campo === "asignado_a" ? (texto?.toLowerCase() ?? null) : texto;
  }
  if ("nombres" in v && !v.nombres) return "nombres es obligatorio";
  return v;
}

// Traduce las restricciones de la base a errores legibles.
function errorDeBase(e: unknown): string {
  const m = String(e);
  if (m.includes("socios.numero")) return "ya existe un socio con ese número";
  if (m.includes("UNIQUE")) return "ya existe un socio con ese identificador";
  if (m.includes("FOREIGN KEY")) return "tipo de socio inexistente";
  throw e;
}

// Devuelve un mensaje si el tipo de socio no se puede asignar.
async function revisarTipo(db: D1Database, tipoId: unknown, persona: string, nuevo = false) {
  const tipo = await db
    .prepare("SELECT nombre, persona, al_ingresar FROM tipos_socio WHERE id = ?")
    .bind(tipoId)
    .first<{ nombre: string; persona: string | null; al_ingresar: number }>();
  if (!tipo) return "tipo de socio inexistente";
  if (tipo.persona && tipo.persona !== persona) {
    const clase = tipo.persona === "juridica" ? "jurídicas" : "naturales";
    return `el tipo ${tipo.nombre} es solo para personas ${clase}`;
  }
  if (nuevo && !tipo.al_ingresar) return `el tipo ${tipo.nombre} no se asigna al crear un socio`;
  return null;
}

export const socios = new Hono<AppEnv>();

socios.get("/", async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT s.*, t.nombre AS tipo, g.fecha AS ultimo_contacto
     FROM socios s
     JOIN tipos_socio t ON t.id = s.tipo_id
     LEFT JOIN seguimientos g ON g.id = (SELECT MAX(id) FROM seguimientos WHERE socio_id = s.id)
     ORDER BY COALESCE(s.apellidos, s.nombres) COLLATE NOCASE, s.nombres COLLATE NOCASE`,
  ).all();
  return c.json(results);
});

socios.get("/:id", async (c) => {
  const id = c.req.param("id");
  const socio = await c.env.DB.prepare("SELECT * FROM socios WHERE id = ?").bind(id).first();
  if (!socio) return c.json({ error: "no existe" }, 404);
  const { results } = await c.env.DB.prepare(
    "SELECT * FROM seguimientos WHERE socio_id = ? ORDER BY id DESC",
  )
    .bind(id)
    .all();
  return c.json({ ...socio, seguimientos: results });
});

socios.post("/:id/seguimientos", async (c) => {
  const cuerpo = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  const { canal, nota } = cuerpo ?? {};
  if (!CANALES.includes(canal as string)) return c.json({ error: "canal inválido" }, 400);
  if (nota != null && typeof nota !== "string") return c.json({ error: "nota debe ser texto" }, 400);

  try {
    const fila = await c.env.DB.prepare(
      `INSERT INTO seguimientos (socio_id, canal, nota, autor)
       VALUES (?, ?, ?, ?) RETURNING *`,
    )
      .bind(c.req.param("id"), canal, (nota as string)?.trim() || null, c.get("usuario"))
      .first();
    return c.json(fila, 201);
  } catch (e) {
    if (String(e).includes("FOREIGN KEY")) return c.json({ error: "no existe" }, 404);
    throw e;
  }
});

socios.post("/", async (c) => {
  const v = leer(await c.req.json().catch(() => null));
  if (typeof v === "string") return c.json({ error: v }, 400);
  if (!v.nombres || !v.tipo_id) return c.json({ error: "nombres y tipo_id son obligatorios" }, 400);

  const problema = await revisarTipo(c.env.DB, v.tipo_id, String(v.persona ?? "natural"), true);
  if (problema) return c.json({ error: problema }, 400);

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
  if ("persona" in v) return c.json({ error: "el tipo de persona no se puede cambiar" }, 400);
  const columnas = CAMPOS.filter((k) => k in v);
  if (columnas.length === 0) return c.json({ error: "nada que actualizar" }, 400);

  if ("tipo_id" in v) {
    const socio = await c.env.DB.prepare("SELECT persona FROM socios WHERE id = ?")
      .bind(c.req.param("id"))
      .first<{ persona: string }>();
    if (!socio) return c.json({ error: "no existe" }, 404);
    const problema = await revisarTipo(c.env.DB, v.tipo_id, socio.persona);
    if (problema) return c.json({ error: problema }, 400);
  }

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
