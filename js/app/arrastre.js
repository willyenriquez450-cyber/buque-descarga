/* arrastre.js · Descarga de buque TAGSA
   Arrastre: leerlo (pegado o Excel), corregir horas UTC y repartir a proveedores y productos.
   Se carga en el orden de index.html; todos comparten el mismo alcance global. */
// ---------- Arrastre → proveedores ----------
function productoPorNombre(nm) {
  nm = String(nm ?? "").trim();
  if (!nm) return null;
  let p = S.productos.find(x => norm(x.nombre) === norm(nm));
  if (!p) {
    p = { id: uid(), nombre: nm, color: PALETA[S.productos.length % PALETA.length] };
    S.productos.push(p);
  }
  return p;
}
// Si el arrastre no trae proveedor ni producto y solo hay un proveedor (o un producto),
// los viajes son de ese proveedor / producto (caso normal: un consignatario por buque)
const esDelProveedor = (v, p) =>
  v.proveedor ? norm(v.proveedor) === norm(p.nombre) : S.proveedores.length === 1 && S.proveedores[0] === p;
function esDelProducto(v, pr) {
  if (v.producto) return norm(v.producto) === norm(pr.nombre);
  const f = S.proveedores.filter(x => x.prod === pr.id);
  if (v.proveedor) return f.some(x => norm(x.nombre) === norm(v.proveedor));
  const usados = [...new Set(S.proveedores.map(x => x.prod).filter(Boolean))];
  return usados.length ? usados.length === 1 && usados[0] === pr.id : S.productos.length === 1;
}
function aplicarArrastre() {
  if (!conArrastre()) return;
  const mp = mapaPlacas();
  for (const v of S.viajes) {
    if (v.trArr == null) v.trArr = v.transporte || "";
    if (v.prArr == null) v.prArr = v.producto || "";
    const m = v.placa && mp[norm(v.placa)];
    if (!m) {
      v.transporte = v.trArr || v.transporte;
      continue;
    }
    // La placa está en un listado: el transporte es el del listado
    const nom = String(m.t.nombre || "").trim();
    v.transporte = nom || (v.trArr && v.trArr !== "Sin transporte" ? v.trArr : nombreSlot(m.t, m.i));
    if (!v.piloto && m.p.piloto) v.piloto = m.p.piloto;
  }
  // Producto: si el arrastre no lo trae, es el que jala el transporte (Configuración)
  for (const v of S.viajes) {
    const t = (S.transportes || []).find(
      x => x.producto && x.nombre && claveTransporte(x.nombre) === claveTransporte(v.transporte)
    );
    const pr = t && S.productos.find(p => p.id === t.producto);
    v.producto = v.prArr || (pr ? pr.nombre : "");
  }
  const sal = salidos();
  for (const v of viajesVis()) {
    if (!v.proveedor) continue;
    if (!S.proveedores.some(p => norm(p.nombre) === norm(v.proveedor))) {
      const pr = productoPorNombre(v.producto);
      S.proveedores.push({
        id: uid(),
        nombre: v.proveedor,
        prod: pr ? pr.id : S.productos[0]?.id || "",
        bodega: num(v.bodega) || 0,
        asignado: 0,
        descargado: 0,
        despachadas: 0,
        circuito: 0,
      });
    } else if (v.producto) productoPorNombre(v.producto);
  }
  for (const p of S.proveedores) {
    const mios = sal.filter(v => esDelProveedor(v, p));
    p.descargado = Math.round(mios.reduce((a, v) => a + v.tm, 0) * 100) / 100;
    p.despachadas = mios.length;
    if (S.arrastre.conCircuito) p.circuito = viajesVis().filter(v => !(v.tm > 0) && esDelProveedor(v, p)).length;
    if (!num(p.bodega)) {
      const b = mios.find(v => num(v.bodega));
      if (b) p.bodega = num(b.bodega);
    }
  }
  const mb = Math.max(0, ...S.proveedores.map(p => num(p.bodega)), ...S.viajes.map(v => num(v.bodega)));
  if (mb > num(S.buque.bodegas)) S.buque.bodegas = Math.min(9, mb);
  if (!S.buque.inicio && sal.length) S.buque.inicio = fechaLocal(new Date(sal[0].hora));
}

// ---------- Leer arrastre (pegado o Excel) ----------
const CAMPOS = {
  boleta: ["pase", "boleta", "ticket", "guia", "envio", "correlativo"],
  ciclo: ["ciclo"],
  saldo: ["saldo", "acumulado"],
  pendiente: ["pendiente", "pordescargar", "restante"],
  bultos: ["bultos", "sacos"],
  fechahora: ["fechahora", "fechayhora", "fechasalida", "horasalida", "salida", "hora"],
  fecha: ["fecha"],
  entrada: ["horaentrada", "entrada", "ingreso"],
  transporte: ["transporte", "transportista", "empresa", "linea", "fletero"],
  placa: ["placa", "camion", "unidad", "cabezal"],
  piloto: ["piloto", "conductor", "chofer", "motorista"],
  proveedor: ["proveedor", "cliente", "consignatario", "importador", "dueno"],
  producto: ["producto", "grano", "mercaderia"],
  bodega: ["bodega", "hold"],
  neto: ["pesoneto", "neto", "tm", "toneladas", "peso"],
  bruto: ["pesobruto", "bruto"],
  tara: ["tara"],
};
function mapearEncabezados(headers) {
  const m = {},
    usados = new Set();
  const orden = [
    "entrada",
    "bruto",
    "tara",
    "saldo",
    "pendiente",
    "bultos",
    "ciclo",
    "fechahora",
    "fecha",
    "boleta",
    "transporte",
    "placa",
    "piloto",
    "proveedor",
    "producto",
    "bodega",
    "neto",
  ];
  for (const campo of orden) {
    for (let i = 0; i < headers.length; i++) {
      if (usados.has(i)) continue;
      const h = norm(headers[i]);
      if (!h) continue;
      if (CAMPOS[campo].some(k => h.startsWith(k) || (k.length > 4 && h.includes(k)))) {
        m[campo] = i;
        usados.add(i);
        break;
      }
    }
  }
  m.kg = [m.neto, m.bruto].some(i => i != null && /kg|kilo/i.test(String(headers[i])));
  return m;
}
function aFecha(v, base) {
  if (v instanceof Date) return isNaN(v) ? null : v.getTime();
  if (typeof v === "number") {
    // número de serie de Excel
    if (v > 20000) {
      const utc = (v - 25569) * 864e5;
      return Math.round(utc + new Date(utc).getTimezoneOffset() * 6e4);
    }
    if (v >= 0 && v < 1 && base != null) {
      const d = new Date(base);
      d.setHours(0, 0, 0, 0);
      return d.getTime() + Math.round(v * 864e5);
    }
    return null;
  }
  const s = String(v ?? "").trim();
  if (!s) return null;
  let m = s.match(/(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (m) return new Date(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)).getTime();
  m = s.match(
    /(?<!\d)(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([ap]\.?\s*m\.?)?)?/i
  );
  if (m) {
    let [, d, mo, y, h = 0, mi = 0, se = 0, ap] = m;
    y = +y < 100 ? 2000 + +y : +y;
    h = +h;
    if (ap && /p/i.test(ap) && h < 12) h += 12;
    if (ap && /a/i.test(ap) && h === 12) h = 0;
    return new Date(y, mo - 1, d, h, mi, se).getTime();
  }
  m = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]\.?\s*m\.?)?$/i);
  if (m) {
    let h = +m[1];
    if (m[3] && /p/i.test(m[3]) && h < 12) h += 12;
    if (m[3] && /a/i.test(m[3]) && h === 12) h = 0;
    const d = base != null ? new Date(base) : new Date();
    d.setHours(h, +m[2], 0, 0);
    return d.getTime();
  }
  return null;
}
function filasAViajes(matriz) {
  const hi = matriz.findIndex(r => r && r.filter(c => String(c ?? "").trim()).length >= 3);
  if (hi < 0) return { viajes: [], faltan: ["encabezados"] };
  const m = mapearEncabezados(matriz[hi].map(c => String(c ?? "")));
  const faltan = [];
  if (m.neto == null && m.bruto == null) faltan.push("Peso neto");
  if (m.transporte == null) faltan.push("Transporte");
  const viajes = [];
  for (const r of matriz.slice(hi + 1)) {
    if (!r || !r.some(c => String(c ?? "").trim())) continue;
    const g = k => (m[k] != null ? r[m[k]] : "");
    const fechaBase = m.fecha != null ? aFecha(g("fecha")) : null;
    let hora = m.fechahora != null ? aFecha(g("fechahora"), fechaBase) : fechaBase;
    const entrada = m.entrada != null ? aFecha(g("entrada"), fechaBase) : null;
    let tm = m.neto != null ? num(g("neto")) : 0;
    if (!tm && m.bruto != null) tm = num(g("bruto")) - num(g("tara"));
    if (m.kg || tm > 200) tm = tm / 1000;
    tm = Math.round(tm * 1000) / 1000;
    if (!(tm > 0) && !entrada) {
      // pase sin peso: la unidad entró pero no ha cerrado peso
      if (hora != null && String(g("placa") ?? "").trim()) {
        viajes.push({
          boleta: String(g("boleta") ?? "").trim(),
          ciclo: String(g("ciclo") ?? "").trim(),
          hora: null,
          entrada: hora,
          sinPeso: true,
          tm: 0,
          transporte: (s => (s && s === s.toLowerCase() ? s.replace(/\b\p{L}/gu, c => c.toUpperCase()) : s))(
            String(g("transporte") || "Sin transporte")
              .trim()
              .replace(/\s+/g, " ")
          ),
          placa: String(g("placa")).trim(),
          piloto: String(g("piloto") ?? "").trim(),
        });
      }
      continue;
    }
    if (tm > 0 && hora == null) hora = entrada ?? Date.now();
    const tr = String(g("transporte") || "Sin transporte")
      .trim()
      .replace(/\s+/g, " ");
    viajes.push({
      boleta: String(g("boleta") ?? "").trim(),
      ciclo: String(g("ciclo") ?? "").trim(),
      saldo: m.saldo != null ? num(g("saldo")) : null,
      pendiente: m.pendiente != null ? num(g("pendiente")) : null,
      bultos: m.bultos != null ? num(g("bultos")) : null,
      hora: tm > 0 ? hora : null,
      entrada,
      transporte:
        tr === tr.toLowerCase() || tr === tr.toUpperCase()
          ? tr.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase())
          : tr,
      placa: String(g("placa") ?? "").trim(),
      piloto: String(g("piloto") ?? "").trim(),
      proveedor: String(g("proveedor") ?? "").trim(),
      producto: String(g("producto") ?? "").trim(),
      bodega: num(String(g("bodega") ?? "").replace(/\D/g, "")),
      tm: tm > 0 ? tm : 0,
    });
  }
  return { viajes, faltan, conCircuito: m.entrada != null || viajes.some(v => v.sinPeso) };
}
// Algunos sistemas sacan el arrastre en hora UTC (6 h adelante de Guatemala).
// Si los viajes quedan después de la hora en que se cargó el arrastre, se corrigen
// restando la diferencia de zona horaria. Devuelve lo que se restó (ms) o 0.
function corregirHoras(viajes, ref) {
  const hs = viajes.map(v => v.hora).filter(Boolean);
  if (!hs.length || !ref) return 0;
  const max = Math.max(...hs),
    zona = new Date(max).getTimezoneOffset() * 6e4,
    margen = 15 * 6e4;
  if (max <= ref + margen || zona <= 0 || max - zona > ref + margen) return 0;
  for (const v of viajes) {
    if (v.hora) v.hora -= zona;
    if (v.entrada) v.entrada -= zona;
  }
  return zona;
}
function cargarViajes(res, origen) {
  if (!res.viajes.length) {
    toast(
      res.faltan.length ? `No encontré columnas: ${res.faltan.join(", ")}.` : "No encontré viajes en lo que pegaste."
    );
    return;
  }
  foto();
  if (S.muestra) {
    S.viajes = [];
    S.proveedores = [];
    S.buque.inicio = "";
    S.historial = (S.historial || []).filter(h => !h.ejemplo);
    S.transportes = (S.transportes || []).filter(t => t.archivo !== "ejemplo.xlsx");
  }
  const agregar = $("#agregar").checked && !S.muestra;
  const previo = S.muestra ? 0 : previoArrastre(res.viajes);
  let nuevos = res.viajes;
  const corrida = corregirHoras(nuevos, Date.now());
  if (agregar) {
    const clave = v =>
      v.boleta ? "b" + norm(v.boleta).replace(/^0+/, "") : `${norm(v.transporte)}|${norm(v.placa)}|${v.hora}|${v.tm}`;
    const ya = new Set(S.viajes.filter(v => v.tm > 0).map(clave));
    nuevos = res.viajes.filter(v => !ya.has(clave(v)));
    S.viajes = S.viajes.filter(v => v.tm > 0).concat(nuevos);
  } else S.viajes = nuevos;
  S.viajes.sort((a, b) => (a.hora ?? a.entrada ?? 0) - (b.hora ?? b.entrada ?? 0));
  const eraMuestra = S.muestra;
  S.arrastre = { actualizado: Date.now(), conCircuito: !!res.conCircuito, totalBuque: 0, previo };
  const conSaldo = S.viajes.filter(v => v.saldo != null && v.pendiente != null && v.tm > 0);
  if (conSaldo.length) {
    const u = conSaldo.reduce((a, v) => (v.saldo > a.saldo ? v : a));
    S.arrastre.totalBuque = Math.round((u.saldo + u.pendiente) * 100) / 100;
    if (eraMuestra) S.buque.total = 0;
  }
  S.muestra = false;
  fechaSel = null;
  bloqueSel = null;
  aplicarArrastre();
  guardarLocal();
  render(true);
  programarGuardado();
  const sal = nuevos.filter(v => v.tm > 0);
  toast(
    `${origen}: ${sal.length} viajes, ${ntm.format(sal.reduce((a, v) => a + v.tm, 0))} TM` +
      (res.faltan.length ? ` · faltó: ${res.faltan.join(", ")}` : "") +
      (corrida ? ` · horas pasadas a hora de Guatemala (−${corrida / 3600e3} h)` : "")
  );
}
