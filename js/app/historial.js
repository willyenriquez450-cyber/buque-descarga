/* historial.js · Descarga de buque TAGSA
   Historial de buques, regiones y arrastre general.
   Se carga en el orden de index.html; todos comparten el mismo alcance global. */
// ---------- Historial de buques ----------
function resumenActual() {
  const T = totales(),
    sal = todos(),
    b = S.buque;
  const ini = b.inicio ? new Date(b.inicio).getTime() : sal.length ? Math.min(...sal.map(v => v.hora)) : Date.now();
  const fin = T.ultima || Date.now(),
    horas = Math.max(0, (fin - ini) / 3600e3);
  const porT = {},
    porP = {};
  for (const v of sal) {
    const o = porT[v.transporte || "Sin transporte"] || (porT[v.transporte || "Sin transporte"] = { n: 0, tm: 0 });
    o.n++;
    o.tm += v.tm;
  }
  for (const p of S.proveedores) {
    const pr = prod(p.prod);
    const o = porP[pr.nombre] || (porP[pr.nombre] = { color: pr.color, tm: 0 });
    o.tm += num(p.descargado);
  }
  return {
    nombre: b.nombre || "Buque sin nombre",
    viaje: b.viaje,
    muelle: b.muelle,
    total: T.asig,
    desc: T.desc,
    viajes: T.desp,
    inicio: ini,
    fin,
    horas,
    ritmo: horas > 0.25 ? T.desc / horas : 0,
    porT: Object.entries(porT)
      .map(([t, o]) => ({ t, n: o.n, tm: Math.round(o.tm * 100) / 100 }))
      .sort((a, b) => b.tm - a.tm),
    porP: Object.entries(porP)
      .filter(([, o]) => o.tm > 0)
      .map(([p, o]) => ({ p, color: o.color, tm: Math.round(o.tm * 100) / 100 }))
      .sort((a, b) => b.tm - a.tm),
  };
}
function cerrarBuque() {
  const R = resumenActual();
  if (!R.desc && !S.viajes.length) {
    // Buque agregado sin descarga: con otros buques activos, se puede quitar sin guardarlo
    if ((S.otros || []).length && confirm(`¿Quitar ${R.nombre} de los buques en descarga? No tiene viajes.`)) {
      foto();
      const viejo = S,
        [sig, ...resto] = S.otros;
      S = pasarComun(viejo, completarBuque(soloBuque(sig)));
      S.otros = resto;
      recordarSel(S.buque.id);
      fechaSel = null;
      bloqueSel = null;
      aplicarArrastre();
      guardarLocal();
      render(true);
      programarGuardado();
      toast("Buque quitado");
      return;
    }
    toast("Este buque todavía no tiene descarga para guardar.");
    return;
  }
  if (
    !confirm(
      `¿Terminar ${R.nombre} y guardarlo en el historial?\n\n${ntm.format(R.desc)} TM · ${nf.format(R.viajes)} viajes.\nEl tablero queda listo para el siguiente buque (tus listados de pilotos se quedan).`
    )
  )
    return;
  foto();
  const datos = JSON.parse(JSON.stringify(soloBuque(S)));
  S.historial = [{ id: uid(), cerrado: Date.now(), region: REG.id, resumen: R, datos }].concat(
    (S.historial || []).filter(h => !h.ejemplo || S.muestra)
  );
  // Con otros buques en descarga, el tablero pasa al siguiente buque activo
  if ((S.otros || []).length) {
    const viejo = S,
      [sig, ...resto] = S.otros;
    S = pasarComun(viejo, completarBuque(soloBuque(sig)));
    S.otros = resto;
    recordarSel(S.buque.id);
    fechaSel = null;
    bloqueSel = null;
    aplicarArrastre();
    guardarLocal();
    render(true);
    programarGuardado();
    toast(`${R.nombre} guardado en el historial · ahora ves ${S.buque.nombre || "el otro buque"}`);
    irTab("resumen");
    return;
  }
  S.buque = {
    id: uid(),
    nombre: "",
    viaje: "",
    muelle: S.buque.muelle,
    total: "",
    bodegas: S.buque.bodegas,
    capBodegas: [],
    inicio: "",
    meta: "",
  };
  S.viajes = [];
  S.proveedores = [];
  S.arrastre = { actualizado: Date.now(), conCircuito: false, totalBuque: 0 };
  S.muestra = false;
  fechaSel = null;
  bloqueSel = null;
  guardarLocal();
  render(true);
  programarGuardado();
  toast(`${R.nombre} guardado en el historial`);
  irTab("avance");
}
const fechaCorta = t =>
  new Date(t).toLocaleDateString("es-GT", { timeZone: ZONA, day: "numeric", month: "short", year: "numeric" });
// Avance sin buque activo: tarjeta "Listo para el próximo buque" con los pasos y el último buque
function renderNuevo() {
  const sec = $("#avNuevoSec");
  if (!sec) return;
  const activo = (S.viajes || []).length > 0;
  sec.classList.toggle("oculto", activo);
  $("#avProd").classList.toggle("oculto", !activo);
  $("#cerrar2").classList.toggle("oculto", !activo);
  if (activo) return;
  const H = (S.historial || []).slice().sort((a, b) => b.cerrado - a.cerrado),
    u = H[0] && H[0].resumen;
  const listas = (S.transportes || []).filter(t => (t.pilotos || []).length),
    pasoB = !!(S.buque.nombre && num(S.buque.total)),
    pasoL = listas.length > 0;
  const paso = (ok, n, t, s, bt, id) =>
    `<div class="np${ok ? " ok" : ""}"><i>${ok ? "✓" : n}</i><div><b>${t}</b><small>${s}</small></div>${bt ? `<button type="button" id="${id}"${ok ? "" : ' class="pri"'}>${bt}</button>` : ""}</div>`;
  $("#avNuevo").innerHTML =
    `<div class="nh"><div><span class="ntag">Tablero libre</span><h2>Listo para el próximo buque</h2><p>El buque anterior ya quedó guardado en el historial. Tus listados de pilotos se quedan.</p></div>` +
    (u
      ? `<div class="nu"><small>Último buque</small><b>${esc(u.nombre)}</b><span>${esc(ntm.format(u.desc))} TM · ${nf.format(u.viajes)} viajes · ${u.horas ? esc(dur(u.horas * 3600e3)) : "—"} · ${u.ritmo ? nf.format(u.ritmo) + " TM/h" : "—"}</span><span>Terminó ${esc(fechaCorta(u.fin))} ${esc(hm(u.fin))}</span></div>`
      : "") +
    `</div><div class="nps">` +
    paso(
      pasoB,
      1,
      "Datos del buque",
      pasoB
        ? `${esc(S.buque.nombre)} · ${esc(ntm.format(num(S.buque.total)))} TM`
        : "Nombre, carga total y hora de inicio de la operación",
      pasoB ? "Cambiar" : "Poner datos",
      "nIrB"
    ) +
    paso(
      pasoL,
      2,
      "Listados de pilotos",
      pasoL
        ? listas.map(t => `${esc(t.nombre)} · ${t.pilotos.length} unidades`).join(" / ")
        : "Sube el Excel de cada transporte",
      pasoL ? "Revisar" : "Subir listados",
      "nIrL"
    ) +
    paso(
      false,
      3,
      "Pegar el arrastre",
      "Con eso arranca el avance, las unidades y se comparte solo",
      "Pegar arrastre",
      "nIrA"
    ) +
    `</div>`;
  const ir = (tab, sel) => {
    irTab(tab);
    setTimeout(() => {
      const el = sel && $(sel);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 120);
  };
  $("#nIrB").onclick = () => ir("config", "#bf");
  $("#nIrL").onclick = () => ir("config", "#slots");
  $("#nIrA").onclick = () => {
    irTab("resumen");
    setTimeout(() => {
      const b = $("#abrirPega");
      if (b) {
        b.scrollIntoView({ behavior: "smooth", block: "center" });
        if (b.getAttribute("aria-expanded") !== "true") b.click();
      }
    }, 150);
  };
}

function renderHistorial() {
  renderNuevo();
  const el = $("#histL");
  if (!el) return;
  const H = (S.historial || []).slice().sort((a, b) => b.cerrado - a.cerrado);
  const q = norm($("#histBus").value);
  const L = q ? H.filter(h => norm(h.resumen.nombre + " " + (h.resumen.viaje || "")).includes(q)) : H;
  const tm = H.reduce((a, h) => a + h.resumen.desc, 0),
    rp = H.filter(h => h.resumen.ritmo),
    rprom = rp.length ? rp.reduce((a, h) => a + h.resumen.ritmo, 0) / rp.length : 0;
  const mejor = rp.slice().sort((a, b) => b.resumen.ritmo - a.resumen.ritmo)[0];
  $("#histN").innerHTML = [
    [nf.format(H.length), H.length === 1 ? "Buque terminado" : "Buques terminados"],
    [ntm.format(tm) + " TM", "Descargadas en total"],
    [rprom ? nf.format(rprom) + " TM/h" : "—", "Ritmo promedio"],
    [
      mejor ? esc(mejor.resumen.nombre) : "—",
      mejor ? `Mejor ritmo: ${nf.format(mejor.resumen.ritmo)} TM/h` : "Mejor ritmo",
    ],
  ]
    .map(([b, t], i) => `<div${i === 3 ? ' class="best"' : ""}><b>${b}</b><span>${t}</span></div>`)
    .join("");
  const maxR = Math.max(1, ...H.map(h => h.resumen.ritmo || 0));
  el.innerHTML = L.length
    ? L.map((h, i) => {
        const R = h.resumen;
        const tt = R.porT
          .map(
            x =>
              `<div class="hl"><span>${esc(x.t)}</span><span class="n">${nf.format(x.n)} viajes</span><span class="n">${ntm.format(x.tm)} TM</span><span class="n">${nf1.format(R.desc ? (x.tm / R.desc) * 100 : 0)}%</span></div>`
          )
          .join("");
        const pp = R.porP
          .map(
            x =>
              `<div class="hl"><span><i class="sw" style="background:${esc(x.color)}"></i>${esc(x.p)}</span><span class="n">${ntm.format(x.tm)} TM</span></div>`
          )
          .join("");
        return `<details class="hb"${i === 0 && !q ? " open" : ""} data-h="${esc(h.id)}"><summary>
      <div class="hn"><b>${esc(R.nombre)}</b><span>${[R.viaje, R.muelle].filter(Boolean).map(esc).join(" · ")}</span><span>${fechaCorta(R.inicio)} → ${fechaCorta(R.fin)}</span></div>
      <div class="hk"><b>${ntm.format(R.desc)}</b><span>TM</span></div>
      <div class="hk"><b>${nf.format(R.viajes)}</b><span>viajes</span></div>
      <div class="hk"><b>${R.horas ? dur(R.horas * 3600e3) : "—"}</b><span>duración</span></div>
      <div class="hk hr2"><b>${R.ritmo ? nf.format(R.ritmo) : "—"}</b><span>TM/h</span><i class="rb"><i style="width:${((R.ritmo || 0) / maxR) * 100}%"></i></i></div>
    </summary><div class="hd">
      <div><h3>Por transporte</h3>${tt || '<p class="note">Sin datos de transporte.</p>'}</div>
      <div><h3>Por producto</h3>${pp || '<p class="note">Sin datos de producto.</p>'}</div>
      ${R.total ? `<div><h3>Merma</h3><div class="hl"><span>Plano ${ntm.format(R.total)} TM · descargado ${ntm.format(R.desc)} TM</span><span class="n">${R.total > R.desc ? ntm.format(R.total - R.desc) + " TM" : "sin merma"}</span><span class="n">${nf1.format(R.total > R.desc ? ((R.total - R.desc) / R.total) * 100 : 0)}%</span></div></div>` : ""}
      <div class="acts"><button data-ha="wa">WhatsApp</button>${h.datos ? `<button data-ha="xl">Excel de este buque</button><button data-ha="ver">Abrir en el tablero</button>` : `<span class="note">Buque de ejemplo</span>`}<button data-ha="del" class="del2">Borrar</button></div>
    </div></details>`;
      }).join("")
    : `<div class="empty">${H.length ? "No hay buques con ese nombre." : "Aún no hay buques terminados. Cuando termines uno, dale “Terminar buque y guardar”."}</div>`;
}

// Pestañas de región con el avance de cada plan
function estadoDe(reg) {
  if (reg.id === REG.id) return S;
  let x = null;
  try {
    x = JSON.parse(localStorage.getItem(reg.clave) || "null");
  } catch (e) {}
  return x && x.buque && x.v >= 2 ? x : estadoDe.cache[reg.id] || (estadoDe.cache[reg.id] = ejemplo(reg));
}
estadoDe.cache = {};
function renderRegiones(T) {
  const el = $("#regiones");
  if (!el) return;
  if (!CON_REGIONES) {
    el.hidden = true;
    return;
  }
  el.innerHTML = Object.values(REGIONES)
    .map(reg => {
      let t = T,
        nom = S.buque.nombre;
      if (reg.id !== REG.id) {
        const guard = S;
        try {
          S = estadoDe(reg);
          S.viajes = S.viajes || [];
          S.arrastre = S.arrastre || {};
          S.buque.capBodegas = S.buque.capBodegas || [];
          S.transportes = S.transportes || [];
          nom = S.buque.nombre;
          t = totales();
        } catch (e) {
          t = null;
        }
        S = guard;
      }
      const pc = t && t.asig ? Math.min(100, (t.desc / t.asig) * 100) : 0;
      return `<a class="reg${reg.id === REG.id ? " on" : ""}" href="?region=${reg.id}"${reg.id === REG.id ? ' aria-current="page"' : ""}>
      <span class="rn">${esc(reg.nombre)}</span><span class="rp">${esc(reg.puerto)} · ${esc(nom || "Sin buque")}</span>
      <span class="rb"><i style="width:${pc}%"></i></span><b>${nf1.format(pc)}%</b></a>`;
    })
    .join("");
}

function renderArrastre(T) {
  const sal = salidos();
  const fuera = filtrando() ? (S.viajes || []).filter(v => v.tm > 0).length - sal.length : 0;

  $("#arrInfo").textContent = conArrastre()
    ? `${nf.format(sal.length)} viajes de ${filtrando() ? "tus transportes" : "todos"} · ${ntm.format(T.desc)} TM` +
      (fuera > 0 ? ` · ${nf.format(fuera)} fuera de tus listados no cuentan` : "") +
      ` · actualizado ${diaHora(S.arrastre.actualizado)}`
    : "Sin arrastre cargado";
  if (!sal.length) {
    $("#trans").innerHTML =
      `<div class="empty">Pega el arrastre general arriba para ver cuántas unidades y TM lleva cada transporte.</div>`;
    $("#horas").innerHTML = "";
    $("#horas").hidden = true;
    $("#bita").innerHTML =
      `<div class="empty">Aquí verás, hora por hora, cuántas unidades de cada transporte estuvieron activas y cuántas TM sacaron.</div>`;
    return;
  }
  const fin = Math.max(...sal.map(v => v.hora)),
    hace1 = fin - 3600e3;
  const porT = {};
  for (const v of sal) {
    const k = v.transporte || "Sin transporte";
    const o = porT[k] || (porT[k] = { n: 0, tm: 0, ult: 0, h1: 0, placas: new Set(), pp: {} });
    o.n++;
    o.tm += v.tm;
    o.ult = Math.max(o.ult, v.hora);
    if (v.hora > hace1) o.h1++;
    if (v.placa) {
      o.placas.add(v.placa);
      const q = o.pp[v.placa] || (o.pp[v.placa] = { placa: v.placa, piloto: v.piloto, n: 0, tm: 0 });
      q.n++;
      q.tm += v.tm;
      if (!q.piloto && v.piloto) q.piloto = v.piloto;
    }
  }
  // Unidades en circuito por transporte (las mismas que cuenta el resumen)
  const enCirc = {};
  for (const u of unidades().lista)
    if (u.est !== "f") enCirc[u.transporte || "Sin transporte"] = (enCirc[u.transporte || "Sin transporte"] || 0) + 1;
  const lista = Object.entries(porT).sort((a, b) => b[1].tm - a[1].tm),
    maxTm = lista[0][1].tm;
  $("#trans").innerHTML = lista
    .map(
      ([t, o]) =>
        `<div class="row rt"><div><span class="sw" style="background:${colorTrans(t)}"></span>${esc(t)}<br><small>último ${esc(diaHora(o.ult))}${o.placas.size ? ` · ${o.placas.size} ${o.placas.size === 1 ? "camión" : "camiones"}` : ""}</small></div><div class="bar"><i style="width:${(o.tm / maxTm) * 100}%;background:${colorTrans(t)}"></i></div><small><b class="cnt" style="font-size:22px">${nf.format(o.n)}</b> unid. · ${nf2.format(o.tm)} TM<br>${o.h1} en la última hora<br><span class="tcir"><b>${nf.format(enCirc[t] || 0)}</b> en circuito</span></small>${(() => {
          const top = Object.values(o.pp).sort((a, b) => b.tm - a.tm)[0],
            u = o.placas.size;
          return `<div class="tst"><span><b>${ntm.format(o.tm / o.n)} TM</b> promedio por viaje</span>${u ? `<span><b>${ntm.format(o.tm / u)} TM</b> promedio por unidad</span>` : ""}${top ? `<span class="top" title="Unidad que más lleva"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10v3a5 5 0 0 1-10 0zM5 5H3v1a4 4 0 0 0 4 4M19 5h2v1a4 4 0 0 1-4 4M12 12v4M8 20h8M9 16h6v4H9z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>La que más lleva: <b>${esc(conNum(top.placa))}</b>${top.piloto ? ` · ${esc(top.piloto)}` : ""} · ${nf.format(top.n)} viajes · ${nf2.format(top.tm)} TM</span>` : ""}</div>`;
        })()}</div>`
    )
    .join("");
  $("#transNota").textContent = "Toda la operación";
  // Bitácora cada 4 horas del día elegido
  const ymd = t => {
    const d = new Date(t);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  const dias = [...new Set(sal.map(v => ymd(v.hora)))].sort();
  const fi = $("#fechaBita");
  fi.min = dias[0];
  fi.max = dias[dias.length - 1];
  if (!fechaSel || !fi.value) fechaSel = dias[dias.length - 1];
  if (document.activeElement !== fi) fi.value = fechaSel;
  const [yy, mm, dd] = fechaSel.split("-").map(Number),
    d0 = new Date(yy, mm - 1, dd).getTime();
  const bloques = [];
  for (let i = 0; i < 6; i++) {
    const ini = new Date(yy, mm - 1, dd, i * 4).getTime(),
      fin4 = new Date(yy, mm - 1, dd, i * 4 + 4).getTime();
    bloques.push({ ini, fin: fin4, tm: 0, n: 0, u: new Set(), por: {} });
  }
  for (const v of sal) {
    const blq = bloques.find(b => v.hora >= b.ini && v.hora < b.fin);
    if (!blq) continue;
    blq.tm += v.tm;
    blq.n++;
    const k = v.placa || v.piloto;
    blq.u.add(k);
    const o = blq.por[v.transporte] || (blq.por[v.transporte] = { n: 0, tm: 0, u: new Set(), vs: [] });
    o.n++;
    o.u.add(k);
    o.tm += v.tm;
    o.vs.push(v);
  }
  const mx = Math.max(1, ...bloques.map(c => c.tm));
  const activas = n => `${n} ${n === 1 ? "unidad activa" : "unidades activas"}`;
  // Lo que pasó en cada bloque de 4 h: por transporte, cuántas unidades estuvieron activas y cuánto sacaron
  const tipBloque = c => {
    const fin = new Date(c.fin).getHours() === 0 ? "24:00" : hm24(c.fin);
    if (!c.n) return `<b>${esc(hm24(c.ini))}–${esc(fin)}</b><div class='tt'>Sin salidas en este bloque</div>`;
    return (
      `<b>${esc(hm24(c.ini))}–${esc(fin)}</b><div class='tt'>${activas(c.u.size)} · ${esc(ntm.format(c.tm))} TM</div><ul>` +
      Object.entries(c.por)
        .sort((a, b) => b[1].tm - a[1].tm)
        .map(
          ([t, o]) => `<li><span>${esc(t)}</span><b>${activas(o.u.size)}</b><em>${esc(ntm.format(o.tm))} TM</em></li>`
        )
        .join("") +
      `</ul>`
    );
  };
  $("#horas").hidden = false;
  $("#horas").innerHTML = bloques
    .map(
      c =>
        `<div data-tip="${esc(tipBloque(c))}" style="--h:${(c.tm / mx) * 100}%"><i style="height:${(c.tm / mx) * 100}%"></i>${c.n ? `<b>${esc(ntm.format(c.tm))}</b>` : ""}<span>${esc(hm24(c.ini))}–<wbr>${c.fin - c.ini === 4 * 3600e3 && new Date(c.fin).getHours() === 0 ? "24:00" : esc(hm24(c.fin))}</span></div>`
    )
    .join("");
  const conDatos = bloques.filter(b => b.n).reverse();
  const totDia = bloques.reduce((a, b) => a + b.tm, 0),
    nDia = new Set(bloques.flatMap(b => [...b.u])).size;
  const fechaTxt = new Date(d0).toLocaleDateString("es-GT", {
    timeZone: ZONA,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  $("#bita").innerHTML =
    `<p class="note" style="margin:0 0 4px">${esc(fechaTxt)} · ${esc(activas(nDia))} · ${esc(ntm.format(totDia))} TM</p>` +
    (conDatos.length
      ? `<div class="bita">` +
        conDatos
          .map(b => {
            const ts = Object.entries(b.por).sort((a, c) => c[1].tm - a[1].tm);
            return (
              `<div class="hr"><span>${esc(hm24(b.ini))} – ${new Date(b.fin).getHours() === 0 ? "24:00" : esc(hm24(b.fin))}</span><small>${activas(b.u.size)} · ${esc(ntm.format(b.tm))} TM</small></div>` +
              ts
                .map(
                  ([t, o]) =>
                    `<details class="bt"><summary class="ln"><span class="sw" style="background:${colorTrans(t)}"></span><span>${esc(t)} · <b>${o.u.size}</b> ${o.u.size === 1 ? "unidad activa" : "unidades activas"}</span><small>${esc(ntm.format(o.tm))} TM</small></summary><div class="uls">${o.vs
                      .sort((a, c) => a.hora - c.hora)
                      .map(
                        v =>
                          `<span title="${esc(v.piloto || "")}${v.boleta ? " · boleta " + esc(v.boleta) : ""}"><b>${esc(hm(v.hora))}</b> ${numHtml(v.placa)}${esc(v.placa || "s/placa")}${v.piloto ? ` · ${esc(v.piloto)}` : ""} <i>${esc(ntm.format(v.tm))} TM</i></span>`
                      )
                      .join("")}</div></details>`
                )
                .join("")
            );
          })
          .join("") +
        `</div>`
      : `<div class="empty">No hay viajes en esa fecha.</div>`);
}
