const $ = (id) => document.getElementById(id);
const vista = $("vista");

const ESTADOS = { vigente: "Vigente", por_confirmar: "Por confirmar", baja: "De baja" };
const CANALES = {
  telefono: "Teléfono", whatsapp: "WhatsApp", correo: "Correo", en_persona: "En persona", otro: "Otro",
};

let yo, tipos;
// Los filtros se conservan al entrar y salir de una ficha.
const filtros = { texto: "", estado: "activos", seguimiento: "todos", mios: false };

async function api(ruta, metodo = "GET", cuerpo) {
  const r = await fetch(`/v1/${ruta}`, {
    method: metodo,
    headers: cuerpo ? { "Content-Type": "application/json" } : {},
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const datos = await r.json();
  if (!r.ok) throw new Error(datos.error);
  return datos;
}

// Crea un elemento. El contenido siempre entra como texto, nunca como HTML.
function el(etiqueta, atributos = {}, ...hijos) {
  const nodo = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(atributos)) {
    if (k.startsWith("on")) nodo.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) nodo.setAttribute(k, v === true ? "" : v);
  }
  nodo.append(...hijos.filter((h) => h != null && h !== false));
  return nodo;
}

const opciones = (mapa, actual) =>
  Object.entries(mapa).map(([v, t]) => el("option", { value: v, selected: v === String(actual ?? "") }, t));

const nombre = (s) => [s.apellidos, s.nombres].filter(Boolean).join(", ");
const quien = (email) => yo.usuarios.find((u) => u.email === email)?.nombre || email;
const personas = (actual) => {
  const mapa = { "": "Sin asignar" };
  for (const email of [...yo.usuarios.map((u) => u.email), yo.usuario, actual]) {
    if (email) mapa[email] = quien(email);
  }
  return mapa;
};

// La base guarda las fechas en UTC como "AAAA-MM-DD HH:MM:SS".
const momento = (fecha) => new Date(fecha.replace(" ", "T") + "Z");

const normalizar = (t) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

async function lista() {
  const socios = await api("socios");
  const filas = el("ul");
  const cuenta = el("p", { class: "detalle" });

  function pintar() {
    const texto = normalizar(filtros.texto);
    const elegidos = socios.filter((s) =>
      (filtros.estado === "todos" ||
        (filtros.estado === "activos" ? s.estado !== "baja" : s.estado === filtros.estado)) &&
      (filtros.seguimiento === "todos" ||
        Boolean(s.ultimo_contacto) === (filtros.seguimiento === "contactados")) &&
      (!filtros.mios || s.asignado_a === yo.usuario) &&
      normalizar(`${s.nombres} ${s.apellidos ?? ""} ${s.numero ?? ""} ${s.email ?? ""}`).includes(texto));

    cuenta.textContent = `${elegidos.length} de ${socios.length}`;
    filas.replaceChildren(...elegidos.map((s) =>
      el("li", {}, el("a", { href: `#/socio/${s.id}` },
        el("strong", {}, nombre(s)),
        el("div", { class: "detalle" }, [
          s.numero ? `Nº ${s.numero}` : "Sin número",
          s.tipo,
          ESTADOS[s.estado],
          s.ultimo_contacto ? `Contactado el ${momento(s.ultimo_contacto).toLocaleDateString("es")}` : "Sin contactar",
          s.asignado_a ? quien(s.asignado_a) : null,
        ].filter(Boolean).join(" · "))))));
  }

  const filtrar = (clave) => (e) => {
    filtros[clave] = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    pintar();
  };

  vista.replaceChildren(
    el("div", { class: "filtros" },
      el("input", { type: "search", placeholder: "Buscar", "aria-label": "Buscar", value: filtros.texto, oninput: filtrar("texto") }),
      el("select", { "aria-label": "Estado", onchange: filtrar("estado") },
        ...opciones({ activos: "Vigentes y por confirmar", ...ESTADOS, todos: "Todos" }, filtros.estado)),
      el("select", { "aria-label": "Seguimiento", onchange: filtrar("seguimiento") },
        ...opciones({ todos: "Con o sin contacto", pendiente: "Sin contactar", contactados: "Contactados" }, filtros.seguimiento)),
      el("label", {}, el("input", { type: "checkbox", checked: filtros.mios, onchange: filtrar("mios") }), " Asignados a mí"),
      el("a", { class: "boton", href: "#/nuevo" }, "Nuevo socio")),
    cuenta,
    filas);
  pintar();
}

// Enlaces para llamar, escribir o mandar correo. Un campo puede traer varios valores.
function contactos(s) {
  const enlaces = [];
  for (const tel of (s.telefono ?? "").split(/[,;/]/)) {
    const limpio = tel.replace(/[^\d+]/g, "");
    if (limpio.length < 8) continue;
    // Con más de 10 dígitos el número ya trae código de país, aunque le falte el "+".
    const conPais = limpio.startsWith("+") || limpio.length > 10;
    const internacional = conPais ? limpio.replace("+", "") : yo.prefijo + limpio;
    enlaces.push(
      el("a", { class: "boton", href: yo.prefijo || limpio.startsWith("+") ? `tel:+${internacional}` : `tel:${limpio}` }, `Llamar ${tel.trim()}`),
      el("a", { class: "boton", href: `https://wa.me/${internacional}`, target: "_blank", rel: "noopener noreferrer" }, "WhatsApp"));
  }
  for (const correo of (s.email ?? "").split(/[,;\s]+/).filter((c) => c.includes("@"))) {
    enlaces.push(el("a", { class: "boton", href: `mailto:${correo}` }, correo));
  }
  return el("div", { class: "acciones" }, ...enlaces);
}

function ficha(s) {
  const campo = (etiqueta, clave, atributos = {}) =>
    el("label", {}, etiqueta, el("input", { name: clave, value: s[clave] ?? "", ...atributos }));
  const lista = (etiqueta, clave, mapa) =>
    el("label", {}, etiqueta, el("select", { name: clave }, ...opciones(mapa, s[clave])));
  const area = (etiqueta, clave) => {
    const t = el("textarea", { name: clave, rows: 4 });
    t.value = s[clave] ?? "";
    return el("label", {}, etiqueta, t);
  };
  const fecha = { placeholder: "AAAA, AAAA-MM o AAAA-MM-DD" };
  const enteros = ["tipo_id", "numero", "cuota_acordada"];

  async function guardar(e) {
    e.preventDefault();
    const datos = {};
    // Solo se envía lo que cambió, para no pisar ediciones de otra persona.
    for (const control of e.target.elements) {
      if (!control.name || control.disabled) continue;
      const valor = control.value.trim();
      if (s.id && valor === String(s[control.name] ?? "").trim()) continue;
      datos[control.name] = enteros.includes(control.name)
        ? (valor === "" ? null : Number(valor))
        : valor || null;
    }
    if (s.id && Object.keys(datos).length === 0) return avisar("No hay cambios");
    await intentar(async () => {
      const fila = await api(s.id ? `socios/${s.id}` : "socios", s.id ? "PATCH" : "POST", datos);
      if (s.id) await mostrar();
      else location.hash = `#/socio/${fila.id}`;
      avisar("Guardado");
    });
  }

  // El tipo de persona se elige al crear el socio y después no cambia.
  const persona = lista("Tipo de persona", "persona", { natural: "Natural", juridica: "Jurídica" });
  const selector = persona.querySelector("select");
  selector.disabled = Boolean(s.id);
  const nombres = campo("Nombres", "nombres", { required: true });
  const apellidos = campo("Apellidos", "apellidos");
  const contacto = campo("Persona de contacto", "contacto");
  const tipo = lista("Tipo de socio", "tipo_id", {});
  const selectorTipo = tipo.querySelector("select");
  selectorTipo.required = true;

  // Un campo que no corresponde se oculta y se desactiva, para que no se envíe.
  function ajustar() {
    const juridica = selector.value === "juridica";
    nombres.firstChild.textContent = juridica ? "Razón social" : "Nombres";
    for (const [etiqueta, visible] of [[apellidos, !juridica], [contacto, juridica]]) {
      etiqueta.hidden = !visible;
      etiqueta.querySelector("input").disabled = !visible;
    }
    // Solo se ofrecen los tipos que admiten esta clase de persona y, al crear, los de ingreso.
    const admitidos = tipos.filter((t) =>
      (!t.persona || t.persona === selector.value) && (s.id || t.al_ingresar));
    const elegido = selectorTipo.value || String(s.tipo_id ?? "");
    const actual = admitidos.some((t) => String(t.id) === elegido) ? elegido
      : admitidos.length === 1 ? String(admitidos[0].id) : "";
    selectorTipo.replaceChildren(
      ...(actual ? [] : [el("option", { value: "", selected: true }, "Elegir…")]),
      ...admitidos.map((t) => el("option", { value: t.id, selected: String(t.id) === actual }, t.nombre)));
  }
  selector.addEventListener("change", ajustar);
  ajustar();

  return el("form", { class: "ficha", onsubmit: guardar },
    persona,
    nombres,
    apellidos,
    contacto,
    tipo,
    lista("Estado", "estado", ESTADOS),
    lista("Asignado a", "asignado_a", personas(s.asignado_a)),
    campo("Cuota acordada", "cuota_acordada", { type: "number", min: 0, inputmode: "numeric" }),
    campo("Cuota desde", "cuota_desde", { placeholder: "AAAA-MM" }),
    campo("Correo", "email"),
    campo("Teléfono", "telefono", { inputmode: "tel" }),
    campo("Dirección", "direccion"),
    campo("Identificador (RUT, DNI…)", "identificador"),
    campo("Número de socio", "numero", { type: "number", min: 0 }),
    campo("Fecha de ingreso", "fecha_ingreso", fecha),
    campo("Fecha de baja", "fecha_baja", fecha),
    campo("Motivo de baja", "motivo_baja"),
    area("Notas", "notas"),
    el("button", {}, "Guardar datos"));
}

async function detalle(id) {
  const s = await api(`socios/${id}`);

  async function registrar(e) {
    e.preventDefault();
    await intentar(async () => {
      await api(`socios/${id}/seguimientos`, "POST", Object.fromEntries(new FormData(e.target)));
      await mostrar();
      avisar("Contacto registrado");
    });
  }

  vista.replaceChildren(
    el("a", { href: "#/" }, "← Volver a la lista"),
    el("h2", {}, nombre(s)),
    contactos(s),
    el("h2", {}, "Registrar contacto"),
    el("form", { class: "ficha", onsubmit: registrar },
      el("label", {}, "Canal", el("select", { name: "canal" }, ...opciones(CANALES))),
      el("label", {}, "Qué dijo (cuotas, datos, etc.)", el("textarea", { name: "nota", rows: 3 })),
      el("button", {}, "Registrar")),
    el("ul", {}, ...s.seguimientos.map((g) =>
      el("li", {},
        el("div", { class: "detalle" },
          `${momento(g.fecha).toLocaleString("es")} · ${quien(g.autor)} · ${CANALES[g.canal]}`),
        g.nota ? el("div", { class: "nota" }, g.nota) : null))),
    el("h2", {}, "Datos"),
    ficha(s));
}

const avisar = (texto) => { $("estado").textContent = texto; };

async function intentar(accion) {
  try {
    await accion();
  } catch (error) {
    avisar(error.message);
  }
}

async function mostrar() {
  const [, id] = location.hash.match(/^#\/socio\/(\d+)$/) ?? [];
  if (id) return detalle(id);
  if (location.hash === "#/nuevo") {
    const vacio = { persona: "natural", estado: "vigente" };
    return vista.replaceChildren(el("a", { href: "#/" }, "← Volver a la lista"), el("h2", {}, "Nuevo socio"), ficha(vacio));
  }
  return lista();
}

window.addEventListener("hashchange", () => {
  avisar("");
  window.scrollTo(0, 0);
  intentar(mostrar);
});

await intentar(async () => {
  [yo, tipos] = await Promise.all([api("yo"), api("tipos")]);
  $("titulo").textContent = `Socios · ${yo.organizacion}`;
  await mostrar();
});
