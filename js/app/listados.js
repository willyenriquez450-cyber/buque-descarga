/* listados.js · Descarga de buque TAGSA
   Listados de pilotos: qué viajes cuentan (placa del listado + mismo transporte) y número de unidad.
   Se carga en el orden de index.html; todos comparten el mismo alcance global. */
// ---------- Viajes que cuentan: solo tus listados y su transporte ----------
// Solo cuentan los viajes de las placas/pilotos de tus listados (si hay listados y está activado)
const hayListados = () => (S.transportes || []).some(t => t.pilotos && t.pilotos.length);
const filtrando = () => hayListados(); // con listados, solo cuentan tus pilotos
// Nombre de transporte sin palabras de relleno: "Transportes Reyes Aldana, S.A." = "Reyes Aldana" (también "S . A")
const claveTransporte = t =>
  norm(
    String(t ?? "")
      .toLowerCase()
      .replace(/\b(transportes?|trans|s\s*\.?\s*a\.?|sociedad an[oó]nima|ltda|cia)\b\.?/g, " ")
  );
// Con listados de pilotos, un viaje cuenta solo si su placa está en un listado
// y el transporte del arrastre es el mismo de ese listado (avance, unidades, bitácora y alertas)
function viajesVis() {
  const vs = S.viajes || [];
  if (!filtrando()) return vs;
  const porPlaca = new Map(),
    porPiloto = new Map();
  for (const t of S.transportes)
    for (const p of t.pilotos || []) {
      if (p.placa) porPlaca.set(norm(p.placa), t.nombre);
      if (p.piloto) porPiloto.set(norm(p.piloto), t.nombre);
    }
  const mismoTransporte = (lista, v) => {
    const arr = claveTransporte(v.trArr || v.transporte);
    lista = claveTransporte(lista);
    return !lista || !arr || lista === arr || lista.includes(arr) || arr.includes(lista);
  };
  return vs.filter(v => {
    const k = v.placa ? norm(v.placa) : "";
    if (k && porPlaca.has(k)) return mismoTransporte(porPlaca.get(k), v);
    const pk = !v.placa && v.piloto ? norm(v.piloto) : "";
    return !!pk && porPiloto.has(pk) && mismoTransporte(porPiloto.get(pk), v);
  });
}
// Índice del transporte con listado al que corresponde un nombre del arrastre (o -1)
function listaDeTransporte(nombre) {
  const arr = claveTransporte(nombre);
  if (!arr) return -1;
  return (S.transportes || []).findIndex(t => {
    const c = claveTransporte(t.nombre);
    return (t.pilotos || []).length && c && (c === arr || c.includes(arr) || arr.includes(c));
  });
}
// Placas del arrastre de un transporte con listado que no están en ese listado
function placasNuevas() {
  const enLista = new Set();
  for (const t of S.transportes || []) for (const p of t.pilotos || []) if (p.placa) enLista.add(norm(p.placa));
  const m = new Map();
  for (const v of S.viajes || []) {
    if (!v.placa || enLista.has(norm(v.placa))) continue;
    const i = listaDeTransporte(v.trArr || v.transporte);
    if (i < 0) continue;
    const k = norm(v.placa),
      o = m.get(k) || { i, placa: v.placa, piloto: v.piloto || "", n: 0, tm: 0, last: 0 };
    o.n++;
    o.tm += v.tm || 0;
    o.last = Math.max(o.last, v.hora || 0);
    m.set(k, o);
  }
  return [...m.values()];
}
const salidos = () => viajesVis().filter(v => v.tm > 0);
const todos = () => viajesVis().filter(v => v.tm > 0); // lo que cuenta para el avance (tus listados, si hay)
const todoArrastre = () => (S.viajes || []).filter(v => v.tm > 0);
const conArrastre = () => (S.viajes || []).length > 0;
const colorTrans = (() => {
  const m = {};
  return nombre => {
    const k = norm(nombre);
    if (!(k in m)) m[k] = PAL_TRANS[Object.keys(m).length % PAL_TRANS.length];
    return m[k];
  };
})();
const colorProdNombre = nm => (S.productos.find(p => norm(p.nombre) === norm(nm)) || { color: "#c9a24a" }).color;

// ---------- Transportes y pilotos ----------
function slots() {
  S.transportes = S.transportes || [];
  while (S.transportes.length < 5) S.transportes.push({ id: uid(), nombre: "", archivo: "", fecha: 0, pilotos: [] });
  return S.transportes.slice(0, 5);
}
const nombreSlot = (t, i) => t.nombre || `Transporte ${i + 1}`;
// Número de unidad: el orden de la placa en el listado de su transporte (#1, #2…)
let _mpCache = null,
  _mpKey = "";
function numUnidad(placa) {
  if (!placa) return 0;
  const key = (S.transportes || []).map(t => (t.pilotos || []).length + (t.fecha || 0)).join("|");
  if (key !== _mpKey) {
    _mpKey = key;
    _mpCache = {};
    slots().forEach(t =>
      t.pilotos.forEach((p, j) => {
        if (p.placa) _mpCache[norm(p.placa)] = j + 1;
      })
    );
  }
  return _mpCache[norm(placa)] || 0;
}
const conNum = placa => {
  const n = numUnidad(placa);
  return n ? `#${n} · ${placa}` : placa || "";
};
const numHtml = placa => {
  const n = numUnidad(placa);
  return n ? `<em class="un">#${n}</em>` : "";
};
function mapaPlacas() {
  const m = {};
  slots().forEach((t, i) => {
    for (const p of t.pilotos) if (p.placa) m[norm(p.placa)] = { i, t, p };
  });
  return m;
}
function leerPilotos(matriz) {
  const hi = matriz.findIndex(r => r && r.filter(c => String(c ?? "").trim()).length >= 2);
  if (hi < 0) return [];
  const h = matriz[hi].map(c => norm(c));
  const col = ks => h.findIndex(x => x && ks.some(k => x.startsWith(k) || (k.length > 4 && x.includes(k))));
  const cPil = col(["piloto", "nombre", "conductor", "chofer", "motorista"]),
    cPla = col(["placa", "cabezal", "camion", "unidad"]),
    cLic = col(["licencia"]),
    cTel = col(["telefono", "tel", "celular", "cel"]);
  if (cPil < 0 && cPla < 0) return null;
  return matriz
    .slice(hi + 1)
    .filter(r => r && r.some(c => String(c ?? "").trim()))
    .map(r => ({
      piloto: cPil >= 0 ? String(r[cPil] ?? "").trim() : "",
      placa:
        cPla >= 0
          ? String(r[cPla] ?? "")
              .trim()
              .toUpperCase()
          : "",
      licencia: cLic >= 0 ? String(r[cLic] ?? "").trim() : "",
      telefono: cTel >= 0 ? String(r[cTel] ?? "").trim() : "",
    }))
    .filter(p => p.piloto || p.placa);
}
