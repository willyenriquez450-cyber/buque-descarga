/* calculos.js · Descarga de buque TAGSA
   Cálculos: unidades en circuito, totales, ritmo, fin estimado y bodegas.
   Se carga en el orden de index.html; todos comparten el mismo alcance global. */
// ---------- Cálculos ----------
function cargaTotal() {
  const t = num(S.buque.total);
  if (t > 0) return t;
  if (S.arrastre && S.arrastre.totalBuque > 0) return S.arrastre.totalBuque;
  const caps = (S.buque.capBodegas || []).slice(0, nBodegas()).reduce((a, v) => a + num(v), 0);
  if (caps > 0) return caps;
  return S.proveedores.reduce((a, p) => a + num(p.asignado), 0);
}
// Unidades (camiones) a partir del arrastre y los listados
// Bloques de 4 horas: 00–04, 04–08, … 20–24
const bloqueDe = t => {
  const d = new Date(t),
    h = Math.floor(d.getHours() / 4) * 4;
  return [
    new Date(d.getFullYear(), d.getMonth(), d.getDate(), h).getTime(),
    new Date(d.getFullYear(), d.getMonth(), d.getDate(), h + 4).getTime(),
  ];
};
function rangoUltimo() {
  const sal = salidos();
  return bloqueDe(sal.length ? Math.max(...sal.map(v => v.hora)) : Date.now());
}
function rangoSel() {
  if (!fechaSel || bloqueSel == null) return rangoUltimo();
  const [y, m, d] = fechaSel.split("-").map(Number);
  return [new Date(y, m - 1, d, bloqueSel * 4).getTime(), new Date(y, m - 1, d, bloqueSel * 4 + 4).getTime()];
}
function unidades(rango) {
  const vis = viajesVis(),
    sal = vis.filter(v => v.tm > 0);
  const [ra, rb] = rango || rangoUltimo();
  const ult = sal.length ? Math.max(...sal.map(v => v.hora)) : Date.now();
  // Referencia: la hora de salida más reciente del arrastre (no el reloj del equipo)
  const ref = ult;
  const m = {};
  const clave = (placa, piloto) => (placa ? "p" + norm(placa) : "n" + norm(piloto));
  slots().forEach((t, i) => {
    for (const p of t.pilotos) {
      const k = clave(p.placa, p.piloto);
      if (!m[k])
        m[k] = { placa: p.placa, piloto: p.piloto, transporte: nombreSlot(t, i), salidas: [], tm: 0, entrada: null };
    }
  });
  for (const v of vis) {
    const k = clave(v.placa, v.piloto);
    if (k === "p" || k === "n") continue;
    const u =
      m[k] ||
      (m[k] = { placa: v.placa, piloto: v.piloto, transporte: v.transporte, salidas: [], tm: 0, entrada: null });
    if (!u.piloto && v.piloto) u.piloto = v.piloto;
    if ((!u.transporte || u.transporte === "Sin transporte") && v.transporte) u.transporte = v.transporte;
    if (v.tm > 0) {
      u.salidas.push(v.hora);
      (u.viajes || (u.viajes = [])).push({ hora: v.hora, tm: v.tm, boleta: v.boleta });
      u.tm += v.tm;
    } else if (v.entrada) u.entrada = Math.max(u.entrada || 0, v.entrada);
  }
  const lista = Object.values(m).map(u => {
    u.salidas.sort((a, b) => a - b);
    u.last = u.salidas[u.salidas.length - 1] || 0;
    const difs = [];
    for (let i = 1; i < u.salidas.length; i++) {
      const d = u.salidas[i] - u.salidas[i - 1];
      if (d > 5 * 6e4 && d < 12 * 3600e3) difs.push(d);
    }
    u.vuelta = difs.length ? difs.reduce((a, d) => a + d, 0) / difs.length : 0;
    u.enB = u.salidas.filter(h => h >= ra && h < rb);
    u.tmB = 0;
    const enRango = u.entrada && u.entrada >= ra && u.entrada < rb && u.entrada > (u.enB[u.enB.length - 1] || 0);
    u.abierta = !!(u.entrada && u.entrada > u.last);
    // En circuito: salió en el arrastre en las últimas 4 h. Si pasan 4 h sin salir, va a Alertas.
    const reciente = u.last && u.last <= ref && ref - u.last <= 4 * 3600e3;
    u.est = enRango || (u.abierta && ref - u.entrada <= 4 * 3600e3) ? "d" : reciente ? "c" : "f";
    u.parada = !u.abierta && u.last && ref - u.last > 4 * 3600e3 && ref - u.last < 24 * 3600e3;
    return u;
  });
  const vueltas = lista.filter(u => u.vuelta).map(u => u.vuelta);
  for (const v of sal)
    if (v.hora >= ra && v.hora < rb) {
      const u = m[clave(v.placa, v.piloto)];
      if (u) u.tmB += v.tm;
    }
  return {
    lista,
    ref,
    ra,
    rb,
    vuelta: vueltas.length ? vueltas.reduce((a, d) => a + d, 0) / vueltas.length : 0,
    conEntrada: vis.some(v => v.entrada),
  };
}
const dur = ms => {
  // Se redondea al minuto antes de partir en horas, para que nunca salga "4 h 60 min"
  const t = Math.round(ms / 6e4),
    h = Math.floor(t / 60),
    mi = t % 60;
  return h ? `${h} h ${pad(mi)} min` : `${mi} min`;
};

// Inicio de la operación: la hora que pusiste en Configuración; si no hay, el primer viaje de tus listados
function inicioOp() {
  const i = S.buque.inicio ? new Date(S.buque.inicio).getTime() : NaN;
  if (!isNaN(i)) return i;
  const hs = salidos().map(v => v.hora);
  return hs.length ? Math.min(...hs) : null;
}

function totales() {
  const T = { asig: cargaTotal(), desc: 0, desp: 0, circ: 0 };
  for (const p of S.proveedores) T.circ += num(p.circuito);
  if (conArrastre()) {
    const s = todos(),
      mi = salidos();
    T.desc = s.reduce((a, v) => a + v.tm, 0);
    T.desp = s.length;
    T.ultima = s.length ? Math.max(...s.map(v => v.hora)) : null;
    T.mioTm = mi.reduce((a, v) => a + v.tm, 0);
    T.mioN = mi.length;
    const U = unidades();
    T.circ = U.lista.filter(u => u.est !== "f").length;
  } else
    for (const p of S.proveedores) {
      T.desc += num(p.descargado);
      T.desp += num(p.despachadas);
    }
  // Reporte oficial del puerto: si dice que ya se descargó más que el arrastre pegado, manda el reporte.
  // En cuanto el arrastre pase esa cifra, vuelve a mandar el arrastre (el pendiente sigue bajando normal).
  const of = S.buque.oficial;
  if (of && num(of.tm) > T.desc) {
    T.descArr = T.desc;
    T.desc = num(of.tm);
    T.oficial = of;
  }
  T.rest = Math.max(T.asig - T.desc, 0);
  // Buque marcado como terminado: lo que no salió ya no "falta", es merma, y el avance queda en 100%
  if (S.buque.terminado && T.asig) {
    T.merma = T.rest;
    T.rest = 0;
  }
  T.pct = S.buque.terminado && T.asig ? 1 : T.asig ? Math.min(1, T.desc / T.asig) : 0;
  const ini = S.buque.inicio ? new Date(S.buque.inicio) : null;
  // Si ya se terminó, las horas de operación se cuentan hasta el último viaje (no siguen corriendo con el reloj)
  const finOp = T.asig && T.rest <= 0 && T.ultima ? T.ultima : Date.now();
  T.horas = ini && !isNaN(ini) ? Math.max(0, (finOp - ini) / 3600e3) : 0;
  T.ritmo = T.horas > 0.25 && T.desc > 0 ? T.desc / T.horas : 0;
  if (conArrastre()) {
    // Ritmo real: TM de tus viajes en las últimas 3 h entre el tiempo que de verdad lleva esa ventana.
    // Si la descarga empezó hace menos de 3 h, se divide entre lo que lleva (mínimo 30 min).
    const sal = todos(),
      // "Ahora" = cuando se actualizó el arrastre (lo último que se sabe), así el fin no se corre solo con el reloj
      ahora = Math.max(T.ultima || 0, (S.arrastre && S.arrastre.actualizado) || 0) || Date.now(),
      primero = sal.length ? Math.min(...sal.map(v => v.hora)) : ahora,
      desde = Math.max(ahora - 3 * 3600e3, primero),
      horasV = Math.max(0.5, (ahora - desde) / 3600e3),
      tm3 = sal.filter(v => v.hora >= desde && v.hora <= ahora).reduce((a, v) => a + v.tm, 0);
    // Ritmo por hora cerrada del reloj (ej. 18:00 a 19:00): la última hora completa antes del último viaje
    // del arrastre. Es la misma suma que esa hora en el mapa de calor.
    if (T.ultima) {
      const h1 = Math.floor(T.ultima / 3600e3) * 3600e3 - 3600e3;
      if (h1 >= Math.floor(primero / 3600e3) * 3600e3) {
        T.ritmo1 = sal.filter(v => v.hora >= h1 && v.hora < h1 + 3600e3).reduce((a, v) => a + v.tm, 0);
        T.ritmo1H = h1 + 3600e3; // fin de esa hora
      }
    }
    if (tm3) {
      T.ritmo = tm3 / horasV;
      T.ritmo3 = true;
      T.etaBase = ahora;
    } else if (sal.length) {
      // Sin viajes en las últimas 3 h: promedio desde el primer viaje del arrastre
      T.ritmo = T.desc / Math.max(0.5, (ahora - primero) / 3600e3);
      T.etaBase = ahora;
    }
    // Un solo ritmo en toda la página: el de la última hora cerrada (Resumen, Indicadores, fin estimado, WhatsApp, Excel)
    if (T.ritmo1H != null && T.ritmo1 > 0) {
      T.ritmo = T.ritmo1;
      T.ritmo3 = false;
      T.etaBase = ahora;
    }
  }
  // Fin = (hora del último arrastre) + TM que faltan / ritmo. Solo cambia cuando se pega un arrastre nuevo.
  if (T.ritmo && T.rest) {
    const falta = (T.rest / T.ritmo) * 3600e3,
      base = T.etaBase || Date.now();
    T.eta = new Date(base + falta);
  } else T.eta = null;
  return T;
}
// Bodegas: capacidad opcional; si no hay, se reparte el total parejo.
// Bodegas que traen tu producto (vacío = todas)
const bodegaUsada = b => {
  const sel = S.buque.bodSel || [];
  return !sel.length || sel.includes(b);
};
const prodBodega = b => {
  const id = (S.buque.prodBodegas || [])[b - 1];
  return id ? S.productos.find(p => p.id === id) || null : null;
};
function bodegas() {
  const n = nBodegas(),
    T = totales(),
    caps = [],
    descs = [],
    mezcla = [];
  const capsMan = S.buque.capBodegas || [];
  const viajesConBodega = todos().some(v => num(v.bodega));
  for (let b = 1; b <= n; b++) {
    const provs = S.proveedores.filter(p => +p.bodega === b);
    let cap = num(capsMan[b - 1]) || provs.reduce((a, p) => a + num(p.asignado), 0) || null;
    if (!bodegaUsada(b)) cap = 0; // esta bodega no trae tu producto
    caps.push(cap);
    let d = viajesConBodega
      ? todos()
          .filter(v => num(v.bodega) === b)
          .reduce((a, v) => a + v.tm, 0)
      : provs.reduce((a, p) => a + num(p.descargado), 0);
    descs.push(d);
    const mx = {};
    if (viajesConBodega)
      for (const v of todos().filter(v => num(v.bodega) === b))
        mx[colorProdNombre(v.producto)] = (mx[colorProdNombre(v.producto)] || 0) + v.tm;
    for (const p of provs) mx[prod(p.prod).color] = (mx[prod(p.prod).color] || 0) + (num(p.asignado) || 1);
    // Producto que trae la bodega (Configuración): se pinta de ese color
    const pb = prodBodega(b);
    if (pb && !viajesConBodega) {
      for (const k in mx) delete mx[k];
      mx[pb.color] = 1;
    }
    mezcla.push(mx);
  }
  // Reparto de lo que no tiene capacidad
  const conocida = caps.reduce((a, c) => a + (c || 0), 0),
    sinCap = caps.filter(c => c === null).length;
  const parte = sinCap ? Math.max(T.asig - conocida, 0) / sinCap : 0;
  for (let i = 0; i < n; i++) if (caps[i] === null) caps[i] = parte;
  // Lo descargado que no se sabe de qué bodega salió se reparte según lo que queda
  let sinAsignar = Math.max(T.desc - descs.reduce((a, d) => a + d, 0), 0);
  // Con producto por bodega: lo descargado de cada producto se reparte solo entre sus bodegas
  if (sinAsignar > 0 && !viajesConBodega)
    for (const pr of S.productos) {
      const idx = caps.map((c, i) => i).filter(i => prodBodega(i + 1) === pr);
      if (!idx.length) continue;
      const tmP = todos()
        .filter(v => norm(v.producto) === norm(pr.nombre))
        .reduce((a, v) => a + v.tm, 0);
      if (!tmP) continue;
      const orden = (S.buque.bodOrden || []).map(b => b - 1).filter(i => idx.includes(i));
      if (orden.length) {
        // Se vacían en orden (por ejemplo, lo que falta se está sacando de la última bodega)
        let q = tmP;
        for (const i of [...orden, ...idx.filter(i => !orden.includes(i))]) {
          const r = Math.max(caps[i] - descs[i], 0),
            x = Math.min(r, q);
          descs[i] += x;
          q -= x;
        }
        if (q > 0) descs[orden[orden.length - 1]] += q;
      } else {
        const restos = idx.map(i => Math.max(caps[i] - descs[i], 0)),
          sr = restos.reduce((a, r) => a + r, 0) || 1;
        idx.forEach((i, j) => (descs[i] += (tmP * restos[j]) / sr));
      }
      sinAsignar = Math.max(sinAsignar - tmP, 0);
    }
  if (sinAsignar > 0) {
    const restos = caps.map((c, i) => Math.max(c - descs[i], 0)),
      sr = restos.reduce((a, r) => a + r, 0) || 1;
    for (let i = 0; i < n; i++) descs[i] += (sinAsignar * restos[i]) / sr;
  }
  // Mezcla general por si la bodega no tiene datos
  const general = {};
  for (const v of todos()) general[colorProdNombre(v.producto)] = (general[colorProdNombre(v.producto)] || 0) + v.tm;
  if (!Object.keys(general).length)
    for (const p of S.proveedores) general[prod(p.prod).color] = (general[prod(p.prod).color] || 0) + 1;
  if (!Object.keys(general).length) general[S.productos[0]?.color || "#e9b824"] = 1;
  const recientes = todos().filter(v => v.hora >= Date.now() - 3600e3);
  return caps.map((cap, i) => {
    const b = i + 1,
      rest = Math.max(cap - descs[i], 0);
    const mx = Object.keys(mezcla[i]).length ? mezcla[i] : general,
      sm = Object.values(mx).reduce((a, v) => a + v, 0) || 1;
    const provs = S.proveedores.filter(p => +p.bodega === b);
    const activa =
      provs.some(p => num(p.circuito) > 0) ||
      recientes.some(v => num(v.bodega) === b) ||
      (!provs.length && !viajesConBodega && (T.circ > 0 || recientes.length > 0));
    return {
      b,
      tot: cap,
      desc: Math.min(descs[i], cap),
      rest,
      activa: activa && bodegaUsada(b),
      sinCarga: !bodegaUsada(b),
      capas: Object.entries(mx).map(([color, w]) => ({ color, tm: (rest * w) / sm })),
    };
  });
}
function dibujar() {
  const T = totales();
  window.dibujarBarco($("#ship"), {
    bodegas: bodegas(),
    carga: T.asig ? T.rest / T.asig : 0,
    nombre: S.buque.nombre,
    clima: typeof CLIMA === "undefined" ? null : CLIMA,
  });
}
