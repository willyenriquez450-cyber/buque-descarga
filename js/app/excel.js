/* excel.js · Descarga de buque TAGSA
   Excel: importar datos del tablero y exportar el reporte con diseño TAGSA.
   Se carga en el orden de index.html; todos comparten el mismo alcance global. */
// ---------- Excel: importar datos del tablero ----------
const tomar = (r, ...ks) => {
  for (const k of Object.keys(r)) if (ks.some(x => norm(k).startsWith(x))) return r[k];
  return "";
};
$("#fi").addEventListener("change", async e => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  if (!window.XLSX) {
    toast("El lector de Excel necesita internet. Intenta de nuevo.");
    return;
  }
  try {
    const wb = XLSX.read(await f.arrayBuffer(), { cellDates: true });
    const hoja = n => {
      const k = wb.SheetNames.find(x => norm(x).startsWith(n));
      return k ? XLSX.utils.sheet_to_json(wb.Sheets[k], { defval: "" }) : null;
    };
    const filas = hoja("proveedor"),
      arrK = wb.SheetNames.find(x => norm(x).startsWith("arrastre"));
    if (!filas && !arrK && !hoja("buque")) {
      cargarViajes(
        filasAViajes(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "", raw: true })),
        "Arrastre importado"
      );
      return;
    }
    foto();
    if (S.muestra) {
      S.viajes = [];
      S.arrastre = { actualizado: Date.now(), conCircuito: false };
    }
    for (const r of hoja("producto") || []) {
      const p = productoPorNombre(tomar(r, "producto", "nombre"));
      const col = String(tomar(r, "color")).trim();
      if (p && /^#[0-9a-f]{6}$/i.test(col)) p.color = col;
    }
    const mapa = {
      nombre: "nombre",
      buque: "nombre",
      viaje: "viaje",
      muelle: "muelle",
      bodegas: "bodegas",
      numerodebodegas: "bodegas",
      cargatotaltm: "total",
      cargatotaldelbuquetm: "total",
      cargatotal: "total",
      totaltm: "total",
      iniciodedescarga: "inicio",
      inicio: "inicio",
    };
    for (const r of hoja("buque") || []) {
      const c = norm(tomar(r, "campo")),
        v = tomar(r, "valor"),
        m = c.match(/^bodega(\d)/);
      if (m) {
        S.buque.capBodegas = S.buque.capBodegas || [];
        S.buque.capBodegas[+m[1] - 1] = num(v);
        continue;
      }
      const key = mapa[c];
      if (key)
        S.buque[key] = key === "bodegas" || key === "total" ? num(v) : v instanceof Date ? fechaLocal(v) : String(v);
    }
    if (filas)
      S.proveedores = filas
        .map(r => {
          const nm = String(tomar(r, "proveedor", "nombre")).trim();
          if (!nm) return null;
          const p = productoPorNombre(tomar(r, "producto"));
          return {
            id: uid(),
            nombre: nm,
            prod: p ? p.id : S.productos[0]?.id || "",
            bodega: num(String(tomar(r, "bodega")).replace(/\D/g, "")),
            asignado: num(tomar(r, "asignado")),
            descargado: num(tomar(r, "descargado")),
            despachadas: num(tomar(r, "despachada")),
            circuito: num(tomar(r, "encircuito", "circuito")),
          };
        })
        .filter(Boolean);
    {
      const pil = hoja("piloto");
      if (pil && pil.length) {
        const g = {};
        for (const r of pil) {
          const t = String(tomar(r, "transporte") || "").trim(),
            pl = String(tomar(r, "placa") || "").trim(),
            pi = String(tomar(r, "piloto") || "").trim();
          if (!t || (!pl && !pi)) continue;
          (g[t] ||= []).push({
            piloto: pi,
            placa: pl,
            licencia: String(tomar(r, "licencia") || ""),
            telefono: String(tomar(r, "telefono") || ""),
          });
        }
        const ts = Object.entries(g).slice(0, 5);
        if (ts.length)
          S.transportes = ts.map(([nombre, pilotos]) => ({
            id: uid(),
            nombre,
            archivo: f.name,
            fecha: Date.now(),
            pilotos,
          }));
      }
    }
    if (arrK) {
      const res = filasAViajes(XLSX.utils.sheet_to_json(wb.Sheets[arrK], { header: 1, defval: "", raw: true }));
      const previo = previoArrastre(res.viajes);
      S.viajes = res.viajes;
      S.arrastre = { actualizado: Date.now(), conCircuito: !!res.conCircuito, previo };
    }
    S.muestra = false;
    aplicarArrastre();
    guardarLocal();
    render(true);
    programarGuardado();
    toast(`Importado: ${S.proveedores.length} proveedores` + (conArrastre() ? `, ${salidos().length} viajes` : ""));
  } catch (err) {
    toast("No pude leer ese archivo. ¿Es un Excel válido?");
  }
});

// ---------- Excel: exportar reporte con diseño TAGSA ----------
const cargarScript = src =>
  new Promise((ok, mal) => {
    const sc = document.createElement("script");
    sc.src = src;
    sc.onload = ok;
    sc.onerror = mal;
    document.head.appendChild(sc);
  });
async function exportar() {
  // Todo lo del buque se lee antes de esperar nada (el historial cambia S solo por un momento)
  const T = totales(),
    b = S.buque,
    r2 = x => Math.round((x || 0) * 100) / 100,
    sal = salidos();
  const xd = t => {
    const d0 = new Date(t);
    return new Date(t - d0.getTimezoneOffset() * 6e4);
  }; // Excel guarda la hora local tal cual
  const U = unidades(),
    ahora = Date.now();
  // Mismas cuentas que la pantalla: si ya terminó, la duración va del inicio de la operación al último camión
  const acabo = !!T.asig && T.rest <= 0 && !!T.ultima,
    i0 = acabo ? inicioOp() : null,
    durOp = acabo && i0 && T.ultima > i0 ? (T.ultima - i0) / 3600e3 : 0;
  const etiqueta = { c: acabo ? "Terminó" : "En circuito", d: "Sin cerrar peso", f: "Sin salidas" };
  const porT = {};
  for (const v of sal) {
    const k = v.transporte || "Sin transporte";
    const o = porT[k] || (porT[k] = { n: 0, tm: 0, pp: {} });
    o.n++;
    o.tm += v.tm;
    if (v.placa) {
      const q = o.pp[v.placa] || (o.pp[v.placa] = { n: 0, tm: 0 });
      q.n++;
      q.tm += v.tm;
    }
  }
  const totTm = Object.values(porT).reduce((a, o) => a + o.tm, 0) || 1;
  const transportes = Object.entries(porT)
    .sort((a, c) => c[1].tm - a[1].tm)
    .map(([t, o]) => {
      const pl = Object.entries(o.pp).sort((a, c) => c[1].tm - a[1].tm)[0],
        cam = Object.keys(o.pp).length;
      return {
        t,
        n: o.n,
        camiones: cam,
        tm: r2(o.tm),
        pct: o.tm / totTm,
        prom: r2(o.tm / o.n),
        promU: cam ? r2(o.tm / cam) : null,
        top: pl ? `${conNum(pl[0])} · ${pl[1].n} viajes · ${ntm.format(pl[1].tm)} TM` : "",
      };
    });
  // Bitácora por día y bloque de 4 h
  const bit = [],
    dias = {};
  for (const v of sal) {
    const dd = new Date(v.hora),
      k = fechaLocal(dd).slice(0, 10),
      bq = (dd.getHours() / 4) | 0;
    ((dias[k] ||= {})[bq] ||= []).push(v);
  }
  for (const k of Object.keys(dias).sort().reverse()) {
    const [y, m, dn] = k.split("-").map(Number),
      nomDia = new Date(y, m - 1, dn).toLocaleDateString("es-GT", {
        timeZone: ZONA,
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      });
    for (const bq of Object.keys(dias[k])
      .map(Number)
      .sort((a, c) => c - a)) {
      const vs = dias[k][bq],
        tb = r2(vs.reduce((a, v) => a + v.tm, 0)),
        pt = {};
      for (const v of vs) (pt[v.transporte || "Sin transporte"] ||= []).push(v);
      Object.entries(pt)
        .sort((a, c) => c[1].length - a[1].length)
        .forEach(([t, l], idx) =>
          bit.push({
            fecha: nomDia.charAt(0).toUpperCase() + nomDia.slice(1),
            bloque: `${pad(bq * 4)}:00–${pad(bq * 4 + 4)}:00`,
            primero: idx === 0,
            totBloque: tb,
            t,
            u: new Set(l.map(v => norm(v.placa) || norm(v.piloto))).size,
            n: l.length,
            tm: r2(l.reduce((a, v) => a + v.tm, 0)),
            placas: l
              .sort((a, c) => a.hora - c.hora)
              .map(v => `${hm(v.hora)} ${conNum(v.placa || "s/placa")}`)
              .join(", "),
          })
        );
    }
  }
  const fuera = U.lista
    .filter(u => u.parada)
    .sort((a, c) => a.last - c.last)
    .map(u => ({
      t: u.transporte,
      n: numUnidad(u.placa) || null,
      placa: u.placa,
      piloto: u.piloto,
      ult: xd(u.last),
      horas: (ahora - u.last) / 3600e3,
    }));
  const unidadesX = U.lista
    .slice()
    .sort((a, c) => (a.transporte || "").localeCompare(c.transporte || "") || numUnidad(a.placa) - numUnidad(c.placa))
    .map(u => ({
      n: numUnidad(u.placa) || null,
      placa: u.placa,
      piloto: u.piloto,
      t: u.transporte,
      est: u.abierta ? "Sin cerrar peso" : etiqueta[u.est] || "",
      viajes: u.salidas.length,
      tm: r2(u.tm),
      ult: u.last ? xd(u.last) : null,
      vuelta: u.vuelta ? u.vuelta / 3600e3 : null,
    }));
  const pilotos = [];
  slots().forEach((t, i) => {
    const st = statsSlot(t, i);
    t.pilotos.forEach((p, j) => {
      const o = st.porPlaca[norm(p.placa)] || { n: 0, tm: 0 };
      pilotos.push({
        t: nombreSlot(t, i),
        n: j + 1,
        piloto: p.piloto,
        placa: p.placa,
        licencia: p.licencia,
        telefono: p.telefono,
        viajes: o.n,
        tm: r2(o.tm),
      });
    });
  });
  const filasB = [
    ["Nombre", b.nombre],
    ["Viaje", b.viaje],
    ["Muelle", b.muelle],
    ["Carga total TM", num(b.total) || ""],
    ["Bodegas", b.bodegas],
    ["Inicio de descarga", b.inicio],
  ];
  (b.capBodegas || []).forEach((c, i) => {
    if (num(c)) filasB.push([`Bodega ${i + 1} TM`, num(c)]);
  });
  const datos = {
    generadoTxt:
      new Date().toLocaleString("es-GT", {
        timeZone: ZONA,
        weekday: "short",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }) + ampm(Date.now()),
    buque: { nombre: b.nombre, viaje: b.viaje, muelle: b.muelle },
    productos: S.productos.map(p => ({ nombre: p.nombre, color: p.color })),
    avance: T.pct || 0,
    k: {
      total: r2(T.asig),
      desc: r2(T.desc),
      rest: r2(T.rest),
      viajes: T.desp,
      circ: T.circ,
      ritmo: Math.round(T.ritmo || 0),
      eta: T.eta
        ? T.eta.toLocaleString("es-GT", {
            timeZone: ZONA,
            weekday: "short",
            day: "numeric",
            month: "short",
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23",
          }) + ampm(T.eta)
        : "",
      horas: T.horas,
      ultimo: T.ultima ? diaHora(T.ultima) : "",
      acabo,
      durTxt: durOp
        ? `${dur(T.ultima - i0)} de descarga (desde ${diaHora(i0)})`
        : T.horas > 0
          ? `${nf1.format(T.horas)} h de operación`
          : "",
      ritmoTot: Math.round(durOp > 0.25 ? T.desc / durOp : T.ritmo || 0),
      ultCamion: T.ultima ? hm(T.ultima) : "",
    },
    transportes,
    bodegas: bodegas()
      .filter(h => !h.sinCarga)
      .map(h => ({ b: h.b, tot: r2(h.tot), desc: r2(h.desc), rest: r2(h.rest), pct: h.tot ? h.desc / h.tot : 0 })),
    bitacora: bit,
    fuera,
    unidades: unidadesX,
    pilotos,
    arrastre: (S.viajes || [])
      .filter(v => v.tm > 0 || v.sinPeso)
      .map((v, i) => ({
        i: i + 1,
        ciclo: v.ciclo,
        boleta: v.boleta,
        num: numUnidad(v.placa) || null,
        placa: v.placa,
        piloto: v.piloto,
        transporte: v.transporte,
        fecha: xd(v.hora || v.entrada),
        tm: v.tm || null,
        saldo: v.saldo,
        pendiente: v.pendiente,
        bultos: v.bultos,
        proveedor: v.proveedor,
        producto: v.producto,
      })),
    proveedores: S.proveedores.map(p => ({
      nombre: p.nombre,
      producto: prod(p.prod).nombre,
      bodega: p.bodega ? `B${p.bodega}` : "",
      asignado: num(p.asignado) || null,
      descargado: r2(num(p.descargado)),
      despachadas: num(p.despachadas),
      circuito: num(p.circuito),
    })),
    buqueFilas: filasB.map(([campo, valor]) => ({ campo, valor })),
    // Cierre: tiempos y demoras (mismas cuentas de Indicadores)
    salidas: (() => {
      const { ev } = salidasPorDia();
      return ev
        .slice()
        .sort((a, c) => a.salio - c.salio)
        .map(e => ({
          dia: diaCorto(gt(e.salio).dia),
          t: e.u.tr,
          n: numUnidad(e.u.placa) || null,
          placa: e.u.placa,
          piloto: e.u.piloto,
          viajes: e.n,
          salio: xd(e.salio),
          volvio: e.volvio ? xd(e.volvio) : null,
          estado: e.volvio ? "Regresó" : "No regresó",
          fuera: e.volvio ? dur(e.volvio - e.salio) : "",
        }));
    })(),
    cierre: (() => {
      const E = datosEjecutivo();
      return {
        operadasTxt: dur(E.operadas),
        paradoTxt: dur(E.parado),
        operadas: r2(E.operadas / 3600e3),
        parado: r2(E.parado / 3600e3),
        tmh: r2(E.tmh),
        demoras: (S.demoras || [])
          .slice()
          .sort((a, c) => new Date(a.ini) - new Date(c.ini))
          .map(x => ({
            motivo: x.motivo,
            ini: xd(new Date(x.ini).getTime()),
            fin: xd(new Date(x.fin).getTime()),
            min: Math.round(Math.max(0, new Date(x.fin) - new Date(x.ini)) / 6e4),
            obs: x.obs || "",
          })),
      };
    })(),
  };
  const nombre = `Reporte ${(b.nombre || "buque").replace(/[\\/:*?"<>|]/g, "")} ${fechaLocal(new Date()).slice(0, 10)}.xlsx`;
  if (!window.ExcelJS) {
    try {
      toast("Preparando el Excel…");
      await cargarScript("https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js");
    } catch (e) {}
  }
  if (!window.ExcelJS || !window.armarReporte) {
    toast("El generador de Excel necesita internet. Intenta de nuevo.");
    return;
  }
  let logo = null;
  try {
    logo = await (await fetch("img/logo-tagsa.png")).arrayBuffer();
  } catch (e) {}
  let blob;
  try {
    const wb = window.armarReporte(window.ExcelJS, datos, logo);
    blob = new Blob([await wb.xlsx.writeBuffer()], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
  } catch (e) {
    console.error(e);
    toast("No se pudo armar el Excel.");
    return;
  }
  if (dl) {
    // dentro de Claude
    try {
      await dl.save({ filename: nombre, data: blob });
      toast("Excel listo");
    } catch (e) {
      if (e && e.code !== "declined")
        toast(
          e.code === "host_unavailable"
            ? "Abre la página en un navegador para descargar."
            : "No se pudo descargar el Excel."
        );
    }
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 1000);
  toast("Excel descargado");
}
$("#ex").onclick = () => exportar();
// Menú del celular
const menu = $("#menuActs"),
  mb = $("#menuBtn");
const cerrarMenu = () => {
  menu.classList.remove("open");
  mb.setAttribute("aria-expanded", "false");
};
mb.onclick = e => {
  e.stopPropagation();
  const on = !menu.classList.contains("open");
  menu.classList.toggle("open", on);
  mb.setAttribute("aria-expanded", on);
};
document.addEventListener("click", e => {
  if (!menu.contains(e.target) && e.target !== mb) cerrarMenu();
  else if (e.target.closest("#menuActs button")) setTimeout(cerrarMenu, 150);
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape") cerrarMenu();
});
// Barra fija: aparece cuando el avance ya no se ve
// Ventanas (pestañas)
const TABS = ["resumen", "unidades", "avance", "ejecutivo", "config"];
let tabAct = "resumen",
  statsVisible = true;
const ponerFija = () => {
  const on = tabAct !== "resumen" || !statsVisible;
  $("#fija").classList.toggle("on", on);
  $("#fija").setAttribute("aria-hidden", !on);
};
function irTab(t, sinScroll) {
  if (!TABS.includes(t) || (t === "config" && document.body.classList.contains("pres"))) t = "resumen";
  tabAct = t;
  document.body.dataset.tab = t;
  animar();
  for (const el of document.querySelectorAll("[data-v]")) el.hidden = el.dataset.v !== t;
  $("#smp").hidden = !S.muestra || t !== "resumen"; // el aviso de datos de ejemplo solo cuando son de ejemplo
  for (const b of document.querySelectorAll(".tab")) b.setAttribute("aria-selected", b.dataset.tab === t);
  try {
    localStorage.setItem("tagsa-tab", t);
    history.replaceState(null, "", location.pathname + location.search + (t === "resumen" ? "" : "#" + t));
  } catch (e) {}
  if (!sinScroll) {
    const nav = $("#tabs");
    const y = t === "resumen" ? 0 : nav.offsetTop;
    if (scrollY > y) scrollTo({ top: y, behavior: "smooth" });
  }
  ponerFija();
  if (t === "resumen") requestAnimationFrame(dibujar);
  if (t === "ejecutivo") renderEjecutivo();
}
$("#tabs").addEventListener("click", e => {
  const b = e.target.closest(".tab");
  if (b) irTab(b.dataset.tab);
});
$("#tabs").addEventListener("keydown", e => {
  if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
  const vis = [...document.querySelectorAll(".tab")].filter(b => b.offsetParent);
  const k = vis.findIndex(b => b.dataset.tab === tabAct);
  const n = vis[(k + (e.key === "ArrowRight" ? 1 : vis.length - 1)) % vis.length];
  irTab(n.dataset.tab);
  n.focus();
});
// La franja con el avance aparece cuando la barra de ventanas queda pegada arriba, o fuera de Resumen
if ("IntersectionObserver" in window)
  new IntersectionObserver(([en]) => {
    statsVisible = en.isIntersecting || en.boundingClientRect.top > 0;
    ponerFija();
  }).observe($("#navSentinel"));
{
  const h = location.hash.slice(1);
  let g = null;
  try {
    g = localStorage.getItem("tagsa-tab");
  } catch (e) {}
  irTab(TABS.includes(h) ? h : h === "presentacion" ? "resumen" : g || "resumen", true);
}
$("#cerrar").onclick = cerrarBuque;
$("#cerrar2").onclick = cerrarBuque;
$("#histBus").addEventListener("input", renderHistorial);
$("#histL").addEventListener("click", e => {
  const bt = e.target.closest("button[data-ha]");
  if (!bt) return;
  const h = (S.historial || []).find(x => x.id === bt.closest("[data-h]").dataset.h);
  if (!h) return;
  if (bt.dataset.ha === "wa") {
    const R = h.resumen;
    const txt = [
      `🚢 *${R.nombre}*${[R.viaje, R.muelle].filter(Boolean).length ? " · " + [R.viaje, R.muelle].filter(Boolean).join(" · ") : ""}`,
      `✅ *Descarga terminada*`,
      `📦 ${ntm.format(R.desc)} TM en ${nf.format(R.viajes)} viajes`,
      R.horas ? `🕒 Duración: ${dur(R.horas * 3600e3)} · Ritmo ${nf.format(R.ritmo || 0)} TM/h` : "",
      `📅 ${fechaCorta(R.inicio)} ${hm(R.inicio)} → ${fechaCorta(R.fin)} ${hm(R.fin)}`,
      R.porT.length
        ? "\n*Por transporte*\n" +
          R.porT.map(x => `• ${x.t}: ${ntm.format(x.tm)} TM · ${nf.format(x.n)} viajes`).join("\n")
        : "",
      "TAGSA · Transporte a Granel",
    ]
      .filter(Boolean)
      .join("\n");
    window.open("https://wa.me/?text=" + encodeURIComponent(txt), "_blank", "noopener");
  } else if (bt.dataset.ha === "del") {
    if (!confirm(`¿Borrar ${h.resumen.nombre} del historial?`)) return;
    foto();
    S.historial = S.historial.filter(x => x !== h);
    guardarLocal();
    renderHistorial();
    programarGuardado();
    toast("Buque borrado del historial");
  } else if (bt.dataset.ha === "xl" && h.datos) {
    const g = S;
    S = h.datos;
    S.historial = [];
    try {
      exportar();
    } finally {
      S = g;
    }
  } else if (bt.dataset.ha === "ver" && h.datos) {
    if (
      S.viajes.length &&
      !confirm(
        "Este buque se abre junto al buque actual (los dos quedan en descarga y cambiás entre ellos arriba). ¿Seguimos?"
      )
    )
      return;
    foto();
    const resto = S.historial.filter(x => x !== h);
    // El buque actual sigue activo junto al que se abre (si tiene viajes)
    const otros = (S.otros || []).concat(S.viajes.length ? [soloBuque(S)] : []);
    const viejo = S;
    S = pasarComun(viejo, completarBuque(soloBuque(JSON.parse(JSON.stringify(h.datos)))));
    S.otros = otros;
    S.historial = resto;
    recordarSel(S.buque.id);
    fechaSel = null;
    bloqueSel = null;
    guardarLocal();
    render(true);
    programarGuardado();
    irTab("resumen");
    toast(`${h.resumen.nombre} abierto en el tablero`);
  }
});
