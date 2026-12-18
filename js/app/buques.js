/* buques.js · Descarga de buque TAGSA
   Varios buques trabajando al mismo tiempo.
   S es siempre el buque que se está viendo; los demás buques activos van en S.otros
   (cada uno con su arrastre, listados, proveedores y demoras). El historial es uno solo para todos.
   Cada equipo recuerda qué buque estaba viendo (tagsa-buque-sel); cambiar de buque no publica nada.
   Con un solo buque, la página se ve igual que siempre. */
const CLAVE_SEL = "tagsa-buque-sel";

function idBuque(s) {
  if (!s.buque.id) s.buque.id = uid();
  return s.buque.id;
}
// Deja un buque listo para usarse (campos que pueden faltar en datos viejos)
function completarBuque(s) {
  s.viajes = s.viajes || [];
  s.proveedores = s.proveedores || [];
  s.productos = s.productos || [];
  s.transportes = s.transportes || [];
  s.arrastre = s.arrastre || { actualizado: Date.now(), conCircuito: false };
  s.buque.capBodegas = s.buque.capBodegas || [];
  idBuque(s);
  return s;
}
function normalizarBuques() {
  S.otros = (S.otros || []).filter(o => o && o.buque).map(completarBuque);
  idBuque(S);
}
const todosLosBuques = () => [S, ...(S.otros || [])];
// Copia de un buque sin lo que es de todos (otros buques, historial y la hora de los datos)
function soloBuque(s) {
  const c = { ...s };
  delete c.otros;
  delete c.historial;
  delete c.t;
  delete c.editado;
  return c;
}
// Lo que es de todos los buques (hora de los datos e historial) pasa al buque que queda al frente
function pasarComun(de, a) {
  a.v = de.v || a.v || 2;
  if (de.t != null) a.t = de.t;
  if (de.editado != null) a.editado = de.editado;
  else delete a.editado;
  a.historial = de.historial || [];
  return a;
}
const recordarSel = id => {
  try {
    localStorage.setItem(CLAVE_SEL, id);
  } catch (e) {}
};
const selGuardada = () => {
  try {
    return localStorage.getItem(CLAVE_SEL) || "";
  } catch (e) {
    return "";
  }
};
// Pone al frente (en S) el buque con ese id, sin tocar nada más
function traerBuque(id) {
  normalizarBuques();
  if (idBuque(S) === id) return false;
  const i = S.otros.findIndex(o => idBuque(o) === id);
  if (i < 0) return false;
  const sig = S.otros[i],
    resto = S.otros.filter((_, j) => j !== i),
    viejo = S;
  const antes = soloBuque(S);
  S = pasarComun(viejo, completarBuque(soloBuque(sig)));
  S.otros = [antes, ...resto];
  return true;
}
// Al cargar datos (compartidos o de este equipo): cada equipo sigue viendo el buque que tenía abierto
function aplicarSeleccion() {
  normalizarBuques();
  const id = selGuardada();
  if (id) traerBuque(id);
}
function cambiarBuque(id) {
  if (!traerBuque(id)) return;
  recordarSel(id);
  fechaSel = null;
  bloqueSel = null;
  try {
    localStorage.setItem(CLAVE, JSON.stringify(S));
  } catch (e) {}
  aplicarArrastre();
  render(true);
  toast(`Viendo ${S.buque.nombre || "buque sin nombre"}`);
}
// Agrega un buque nuevo junto al actual. Se copian los listados de pilotos y los productos.
function nuevoBuque() {
  normalizarBuques();
  if (!S.viajes.length && !S.buque.nombre) {
    toast("Este buque está vacío: usalo para el nuevo (nombre, carga y arrastre en Configuración).");
    irTab("config");
    return;
  }
  foto();
  const antes = soloBuque(S),
    viejo = S,
    otros = S.otros || [];
  const n = completarBuque({
    v: 2,
    muestra: false,
    buque: {
      id: uid(),
      nombre: "",
      viaje: "",
      muelle: "",
      total: "",
      bodegas: antes.buque.bodegas || 5,
      capBodegas: [],
      inicio: "",
      meta: "",
    },
    productos: JSON.parse(JSON.stringify(antes.productos || [])),
    proveedores: [],
    transportes: JSON.parse(JSON.stringify(antes.transportes || [])),
    viajes: [],
    arrastre: { actualizado: Date.now(), conCircuito: false, totalBuque: 0 },
    demoras: [],
  });
  S = pasarComun(viejo, n);
  S.otros = [antes, ...otros];
  recordarSel(S.buque.id);
  fechaSel = null;
  bloqueSel = null;
  aplicarArrastre();
  cambio(true);
  irTab("config");
  toast("Buque nuevo agregado: ponele nombre, carga y pegá su arrastre");
}
// Avance de otro buque sin cambiar de buque (para el selector)
function resumenDe(s) {
  if (s === S) return { T: totales(), s };
  const guard = S;
  let T = null;
  try {
    S = completarBuque(s);
    T = totales();
  } catch (e) {
    T = null;
  }
  S = guard;
  return { T, s };
}
function renderBuques() {
  const box = $("#bqs");
  if (!box) return;
  normalizarBuques();
  const L = todosLosBuques();
  box.hidden = L.length < 2;
  if (L.length < 2) {
    box.innerHTML = "";
    return;
  }
  box.innerHTML =
    `<span class="bqsl">Buques en descarga</span>` +
    L.map(s => resumenDe(s))
      .sort((a, b) => (a.s.buque.nombre || "").localeCompare(b.s.buque.nombre || ""))
      .map(({ T, s }) => {
        const on = s === S,
          pc = T && T.asig ? Math.min(100, (T.desc / T.asig) * 100) : 0,
          listo = T && T.asig && T.rest <= 0;
        return `<button type="button" class="bq${on ? " on" : ""}${listo ? " listo" : ""}" data-bq="${esc(s.buque.id)}"${on ? ' aria-current="true"' : ""}><b>${esc(s.buque.nombre || "Buque sin nombre")}</b><small>${esc([s.buque.muelle, T && T.asig ? nf1.format(pc) + "%" : "sin carga"].filter(Boolean).join(" · "))}</small><i style="--w:${pc}%"></i></button>`;
      })
      .join("");
}
$("#bqs").addEventListener("click", e => {
  const b = e.target.closest("[data-bq]");
  if (b && !b.classList.contains("on")) cambiarBuque(b.dataset.bq);
});
$("#nuevoBq").onclick = () => {
  if (!S.viajes.length && !S.buque.nombre) return nuevoBuque();
  if (
    !confirm(
      "¿Agregar otro buque para trabajar al mismo tiempo?\n\nEl buque actual sigue igual. El nuevo empieza vacío con tus mismos listados de pilotos."
    )
  )
    return;
  nuevoBuque();
};
