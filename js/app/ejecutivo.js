/* ejecutivo.js · Descarga de buque TAGSA
   Vista Ejecutiva: cifras grandes, descarga por hora, avance acumulado, bodegas, proveedores,
   demoras (se descuentan de las horas operadas), mapa de calor y vueltas por unidad por día.
   Usa las mismas reglas de toda la página: solo tus listados, TM exactas y hora de Guatemala.
   Se carga en el orden de index.html; todos comparten el mismo alcance global. */
// ---------- Vista Ejecutiva ----------
const MOTIVOS = [
  "Lluvia",
  "Falta de unidades",
  "Desperfecto de grúa",
  "Falta de maquinaria",
  "Barrido de bodega",
  "Otro",
];
const HORA = 3600e3;
// Guatemala no cambia de horario: UTC-6 todo el año
const gt = t => {
  const d = new Date(t - 6 * HORA);
  return { dia: d.toISOString().slice(0, 10), h: d.getUTCHours() };
};
const diaCorto = ymd => {
  const [, m, d] = ymd.split("-");
  return `${d}/${m}`;
};
// Une intervalos que se enciman para no contar dos veces la misma parada
function unirIntervalos(lista) {
  const xs = lista
    .filter(x => x[1] > x[0])
    .sort((a, b) => a[0] - b[0])
    .map(x => [...x]);
  const out = [];
  for (const x of xs) {
    const u = out[out.length - 1];
    if (u && x[0] <= u[1]) u[1] = Math.max(u[1], x[1]);
    else out.push(x);
  }
  return out;
}
function datosEjecutivo() {
  const T = totales(),
    sal = todos()
      .slice()
      .sort((a, b) => a.hora - b.hora),
    dem = (S.demoras || []).map(d => ({ ...d, a: new Date(d.ini).getTime(), b: new Date(d.fin).getTime() }));
  // La operación va desde que empezó (hora de Configuración) hasta que salió el último camión
  const primero = sal.length ? sal[0].hora : 0,
    i0 = inicioOp(),
    ini = sal.length ? (i0 && i0 < primero ? i0 : primero) : 0,
    fin = sal.length ? sal[sal.length - 1].hora : 0,
    ventana = Math.max(0, fin - ini);
  // Demoras dentro de la ventana de operación (inicio de operación a último camión)
  const enVentana = unirIntervalos(dem.map(d => [Math.max(d.a, ini), Math.min(d.b, fin)]));
  const parado = enVentana.reduce((a, x) => a + (x[1] - x[0]), 0),
    operadas = Math.max(0, ventana - parado);
  return {
    T,
    sal,
    dem,
    ini,
    primero,
    fin,
    ventana,
    parado,
    operadas,
    tmh: operadas > 0.25 * HORA ? T.desc / (operadas / HORA) : 0,
    tmhBruto: ventana > 0.25 * HORA ? T.desc / (ventana / HORA) : 0,
  };
}
// Tooltip único para todas las gráficas (pasar el dedo o el mouse)
// Detalle al tocar o pasar el dedo por cualquier gráfica (Indicadores y Bitácora).
// Sale con animación y marca la barra o el punto que se está viendo.
let ACUM = []; // puntos del avance acumulado: { x, y (en %), tip }
function tipEjecutivo() {
  const tip = $("#etip");
  if (!tip || tip._ok) return;
  tip._ok = true;
  let activo = null;
  const colocar = (cx, top) => {
    const w = tip.offsetWidth,
      x = Math.min(innerWidth - w - 8, Math.max(8, cx - w / 2)),
      arriba = top - tip.offsetHeight - 10;
    tip.style.left = x + "px";
    tip.style.top = (arriba < 8 ? top + 26 : arriba) + "px";
  };
  const ver = (html, cx, top) => {
    if (tip.innerHTML !== html) tip.innerHTML = html;
    tip.hidden = false;
    colocar(cx, top);
    requestAnimationFrame(() => tip.classList.add("on"));
  };
  const ocultar = () => {
    tip.classList.remove("on");
    tip.hidden = true;
    if (activo) activo.classList.remove("tipon");
    activo = null;
    const g = $("#exAcum .exguia");
    if (g) g.hidden = true;
  };
  // Avance acumulado: una guía y un punto siguen al dedo o al mouse
  const recorrer = (hit, clientX) => {
    if (!ACUM.length) return;
    const r = hit.getBoundingClientRect(),
      fx = Math.min(1, Math.max(0, (clientX - r.left) / r.width)) * 100;
    let p = ACUM[0];
    for (const q of ACUM) if (Math.abs(q.x - fx) < Math.abs(p.x - fx)) p = q;
    const g = hit.parentElement.querySelector(".exguia");
    g.hidden = false;
    g.style.left = p.x + "%";
    g.querySelector("b").style.top = p.y + "%";
    ver(p.tip, r.left + (r.width * p.x) / 100, r.top + (r.height * p.y) / 100);
  };
  const mover = (x, y, target) => {
    const el = target || document.elementFromPoint(x, y);
    if (!el) return ocultar();
    const hit = el.closest(".exhit");
    if (hit) return recorrer(hit, x);
    const t = el.closest("[data-tip]");
    if (!t) return ocultar();
    if (activo !== t) {
      if (activo) activo.classList.remove("tipon");
      activo = t;
      t.classList.add("tipon");
    }
    const r = t.getBoundingClientRect();
    ver(t.dataset.tip, r.left + r.width / 2, Math.min(r.top, y));
  };
  document.addEventListener("mousemove", e => mover(e.clientX, e.clientY, e.target), { passive: true });
  document.addEventListener("touchstart", e => e.touches[0] && mover(e.touches[0].clientX, e.touches[0].clientY), {
    passive: true,
  });
  document.addEventListener(
    "touchmove",
    e => {
      const t = e.touches[0];
      if (t && (activo || e.target.closest(".exhit"))) mover(t.clientX, t.clientY);
    },
    { passive: true }
  );
  document.addEventListener("scroll", ocultar, { passive: true });
}
// Sub-pestañas de Indicadores: se entra a cada cosa por separado (se recuerda la última)
// Filtro por fecha (mapa de calor y turno día/noche): vacío = todos los días
let fDia = "",
  fCalor = null; // mapa de calor: null = el día de hoy (de 06:00 a 06:00); "" = todos
const filtrarDia = (l, dia) => (fDia ? l.filter(v => dia(v) === fDia) : l);
function pintarFiltroDia(sel, sal, dia) {
  const box = $(sel);
  if (!box) return;
  const dias = [...new Set(sal.map(dia))].sort();
  if (fDia && !dias.includes(fDia)) fDia = "";
  // Una pastilla por fecha (la más reciente primero) para tocar y ver solo ese día
  box.innerHTML = dias.length
    ? `<button type="button" data-fd=""${fDia ? "" : ' class="on"'} aria-pressed="${!fDia}">Todos</button>` +
      [...dias]
        .reverse()
        .map(
          d =>
            `<button type="button" data-fd="${esc(d)}"${d === fDia ? ' class="on"' : ""} aria-pressed="${d === fDia}">${esc(diaCorto(d))}</button>`
        )
        .join("")
    : "";
}
document.addEventListener("change", e => {
  if (!e.target.closest(".fdia input")) return;
  fDia = e.target.value || "";
  renderEjecutivo();
});
document.addEventListener("click", e => {
  const c = e.target.closest(".fdia button[data-cd]");
  if (c) {
    fCalor = c.dataset.cd;
    renderEjecutivo();
    return;
  }
  const b = e.target.closest(".fdia button[data-fd]");
  if (!b) return;
  fDia = b.dataset.fd || "";
  renderEjecutivo();
});
const SUBS = ["panorama", "rendimiento", "bodegas", "demoras", "vueltas", "comparar"];
let subAct = (() => {
  try {
    const v = localStorage.getItem("tagsa-sub");
    return SUBS.includes(v) ? v : "panorama";
  } catch (e) {
    return "panorama";
  }
})();
function irSub(s) {
  if (!SUBS.includes(s)) s = "panorama";
  subAct = s;
  animar();
  for (const el of document.querySelectorAll("#ejecutivo [data-sub]"))
    if (el.tagName === "BUTTON") el.setAttribute("aria-selected", el.dataset.sub === s);
    else el.classList.toggle("off", el.dataset.sub !== s);
  try {
    localStorage.setItem("tagsa-sub", s);
  } catch (e) {}
}
document.addEventListener("click", e => {
  const b = e.target.closest("#exSub [data-sub]");
  if (b) irSub(b.dataset.sub);
});
function renderEjecutivo() {
  const box = $("#ejecutivo");
  if (!box || box.hidden) return;
  tipEjecutivo();
  irSub(subAct);
  const E = datosEjecutivo(),
    { T, sal } = E;
  if (!sal.length) {
    $("#exKpis").innerHTML =
      `<div class="exk"><span>Todavía no hay viajes</span><b>—</b><small>Pega el arrastre para ver la vista ejecutiva.</small></div>`;
    for (const id of [
      "#exHero",
      "#exIns",
      "#exHora",
      "#exAcum",
      "#exBod",
      "#exProv",
      "#exCalor",
      "#exVueltas",
      "#exComp",
      "#exMerma",
    ])
      $(id).innerHTML = "";
    renderDemoras(E);
    return;
  }
  renderMerma(T);
  const prom = T.desp ? T.desc / T.desp : 0;
  // 0. Encabezado ejecutivo: buque, estado, avance en anillo y lo que hay que saber de un vistazo
  const meta = S.buque.meta ? new Date(S.buque.meta).getTime() : null,
    necesario = meta && meta > E.fin && T.rest > 0 ? T.rest / ((meta - E.fin) / HORA) : 0,
    terminado = T.asig && T.rest <= 0;
  const estadoMeta = terminado
    ? ["ok", "Descarga terminada"]
    : !meta || !T.eta
      ? ["", T.eta ? "Sin hora meta" : "Sin ritmo todavía"]
      : T.eta.getTime() <= meta
        ? ["ok", `En tiempo: ${dur(meta - T.eta.getTime())} antes de la meta`]
        : ["mal", `Tarde: ${dur(T.eta.getTime() - meta)} después de la meta`];
  const R = 52,
    CIR = 2 * Math.PI * R;
  $("#exHero").innerHTML = `<div class="exh-l">
      <span class="exh-tag">Indicadores de la descarga</span>
      <h2>${esc(S.buque.nombre || "Buque")}</h2>
      <p>${esc([S.buque.viaje, S.buque.muelle].filter(Boolean).join(" · "))}${S.buque.viaje || S.buque.muelle ? " · " : ""}${esc(diaHora(E.ini))} a ${esc(diaHora(E.fin))}</p>
      <div class="exh-pills"><span class="exp ${estadoMeta[0]}">${esc(estadoMeta[1])}</span><span class="exp">Solo tus listados · hora de Guatemala</span></div>
    </div>
    <div class="exh-c"><svg viewBox="0 0 130 130" aria-label="Avance ${esc(nf1.format(T.pct * 100))}%"><circle cx="65" cy="65" r="${R}" class="bg"/><circle cx="65" cy="65" r="${R}" class="fg" stroke-dasharray="${(CIR * T.pct).toFixed(1)} ${CIR.toFixed(1)}" transform="rotate(-90 65 65)"/></svg><div><b>${esc(nf1.format(T.pct * 100))}%</b><small>descargado</small></div></div>
    <div class="exh-r">
      ${
        T.asig && T.rest <= 0 && T.ultima
          ? `<div><small>Terminó (último viaje)</small><b>${esc(diaHora(T.ultima))}</b></div>
      <div><small>Hora meta</small><b>${meta ? esc(diaHora(meta)) : "—"}</b></div>
      <div><small>Ritmo de la descarga</small><b>${E.tmhBruto ? esc(nf.format(E.tmhBruto)) + " TM/h" : "—"}</b></div>
      <div><small>Duración</small><b>${esc(dur(E.ventana))}</b></div>`
          : `<div><small>Fin estimado</small><b>${T.eta ? esc(diaHora(T.eta)) : "—"}</b></div>
      <div><small>Hora meta</small><b>${meta ? esc(diaHora(meta)) : "—"}</b></div>
      <div><small>${T.ritmo1H != null ? `Ritmo ${pad(gt(T.ritmo1H - HORA).h)}:00–${pad(gt(T.ritmo1H).h)}:00` : "Ritmo actual"}</small><b>${T.ritmo ? esc(nf.format(T.ritmo)) + " TM/h" : "—"}</b></div>
      <div><small>Ritmo necesario</small><b>${necesario ? esc(nf.format(necesario)) + " TM/h" : "—"}</b></div>`
      }
      <button type="button" class="exprint" data-cierre>Reporte de cierre (PDF)</button>
    </div>`;
  // 1. Cifras grandes
  $("#exKpis").innerHTML = [
    ["Descargado", `${ntm.format(T.desc)} TM`, `${nf1.format(T.pct * 100)}% de ${ntm.format(T.asig)} TM`, "pri"],
    ["Pendiente", `${ntm.format(T.rest)} TM`, T.eta ? `fin estimado ${diaHora(T.eta)}` : "—"],
    ["Viajes", nf.format(T.desp), `${nf.format(T.circ)} unidades en circuito`],
    ["Promedio por viaje", `${nf2.format(prom)} TM`, "con peso de salida"],
    [
      "Horas operadas",
      dur(E.operadas),
      E.parado ? `${dur(E.parado)} de demoras descontadas` : "sin demoras registradas",
    ],
    [
      "TM por hora operada",
      `${nf.format(E.tmh)} TM/h`,
      E.parado ? `sin descontar: ${nf.format(E.tmhBruto)} TM/h` : "ritmo de toda la operación",
    ],
  ]
    .map(
      ([l, v, s, c]) =>
        `<div class="exk${c ? " " + c : ""}"><span>${esc(l)}</span><b>${esc(v)}</b><small>${esc(s)}</small></div>`
    )
    .join("");
  // Conclusiones automáticas
  {
    const porU = {};
    for (const v of sal) {
      const k = norm(v.placa) || norm(v.piloto);
      const u = porU[k] || (porU[k] = { placa: v.placa, tm: 0, n: 0 });
      u.tm += v.tm;
      u.n++;
    }
    const top = Object.values(porU).sort((a, b) => b.tm - a.tm)[0];
    const h3 =
        T.ritmo1H != null
          ? T.ritmo1
          : sal.filter(v => v.hora > E.fin - 3 * HORA).reduce((a, v) => a + v.tm, 0) /
            Math.min(3, Math.max(0.5, E.ventana / HORA)),
      gen = E.tmhBruto,
      sube = h3 >= gen;
    const tramo = [0, 0];
    for (const v of sal) tramo[v.hora < E.ini + E.ventana / 2 ? 0 : 1] += v.tm;
    const ins = [
      ["Mejor unidad", top ? top.placa : "—", top ? `${ntm.format(top.tm)} TM en ${top.n} viajes` : ""],
      [
        "Tendencia",
        `${sube ? "▲" : "▼"} ${nf.format(h3)} TM/h`,
        `${T.ritmo1H != null ? `de ${pad(gt(T.ritmo1H - HORA).h)}:00 a ${pad(gt(T.ritmo1H).h)}:00` : "últimas 3 h"} contra ${nf.format(gen)} TM/h de promedio`,
        sube ? "ok" : "mal",
      ],
      ["Primera mitad / segunda", `${ntm.format(tramo[0])} / ${ntm.format(tramo[1])} TM`, "de la ventana de operación"],
      [
        "Para terminar",
        T.rest > 0 ? `${nf.format(Math.ceil(T.rest / (prom || 1) - 1e-9))} viajes` : "Listo",
        T.rest > 0 ? `${ntm.format(T.rest)} TM pendientes` : "descarga completa",
      ],
    ];
    $("#exIns").innerHTML = ins
      .map(
        ([l, v, s, c]) =>
          `<div class="exi${c ? " " + c : ""}"><span>${esc(l)}</span><b>${esc(v)}</b><small>${esc(s)}</small></div>`
      )
      .join("");
  }
  // 2. Descarga por hora (cada hora desde el inicio de la operación hasta el último camión)
  pintarFiltroDia("#exHoraF", sal, v => gt(v.hora).dia);
  const salH = filtrarDia(sal, v => gt(v.hora).dia),
    d0 = fDia ? Date.parse(fDia + "T06:00:00Z") : 0, // 00:00 de ese día en Guatemala
    h0 = Math.floor(Math.max(E.ini, d0) / HORA) * HORA,
    h1 = Math.floor((fDia ? Math.min(E.fin, d0 + 24 * HORA - 1) : E.fin) / HORA) * HORA,
    horas = [];
  for (let h = h0; h <= h1 && horas.length < 96; h += HORA) horas.push({ h, tm: 0, n: 0, vs: [] });
  for (const v of salH) {
    const k = Math.floor((v.hora - h0) / HORA);
    if (horas[k]) {
      horas[k].tm += v.tm;
      horas[k].n++;
      horas[k].vs.push(v);
    }
  }
  // Qué pasó en esa hora: cada salida con su hora, unidad, piloto y TM
  const detalle = vs =>
    vs.length
      ? `<ul>${vs
          .slice(0, 8)
          .map(
            v =>
              `<li><span>${esc(hm(v.hora))}</span><b>${esc(conNum(v.placa) || v.piloto || "—")}</b><em>${esc(ntm.format(v.tm))}</em></li>`
          )
          .join("")}${vs.length > 8 ? `<li class="mas">y ${vs.length - 8} más…</li>` : ""}</ul>`
      : "<br>Sin salidas en esta hora";
  const demEn = h => E.dem.some(d => d.a < h + HORA && d.b > h);
  const mxH = Math.max(...horas.map(x => x.tm), 1),
    mejor = horas.reduce((a, x) => (x.tm > a.tm ? x : a), horas[0]),
    cada = horas.length > 16 ? Math.ceil(horas.length / 12) : 1;
  const promH = horas.reduce((a, x) => a + x.tm, 0) / horas.length;
  $("#exHoraNota").textContent = `Mejor hora: ${hm(mejor.h)} con ${ntm.format(mejor.tm)} TM`;
  $("#exHora").innerHTML =
    `<div class="exbars" style="--n:${horas.length}"><div class="exavg" style="bottom:calc(20px + (100% - 20px) * ${(promH / mxH).toFixed(4)})"><span>Promedio ${esc(nf.format(promH))} TM/h</span></div>` +
    horas
      .map(
        (x, i) =>
          `<div class="exb${demEn(x.h) ? " dem" : ""}" data-tip="${esc(`<b>${esc(diaHora(x.h))}–${esc(hm(x.h + HORA))}</b><div class='tt'>${esc(ntm.format(x.tm))} TM · ${x.n} viaje${x.n === 1 ? "" : "s"}${demEn(x.h) ? " · con demora" : ""}</div>${detalle(x.vs)}`)}"><i style="height:${(x.tm / mxH) * 100}%"></i><span>${i % cada ? "" : esc(hm24(x.h))}</span></div>`
      )
      .join("") +
    `</div><p class="exnota">TM por hora de tus listados${horas.some(x => demEn(x.h)) ? " · las horas rayadas tienen demora registrada" : ""}.</p>` +
    (() => {
      // Tabla hora por hora (hora cerrada del reloj, sin saltarse ninguna): viajes, TM y acumulado
      const variosDias = new Set(horas.map(x => gt(x.h).dia)).size > 1,
        ultimo = Math.max(...sal.map(v => v.hora));
      // Acumulado de toda la operación (con fecha elegida, arranca con lo de los días anteriores)
      const antes = sal.filter(v => v.hora < h0).reduce((a, v) => a + v.tm, 0);
      let acum = antes;
      const filas = horas.map(x => ({ ...x, ac: (acum += x.tm) }));
      return (
        `<div class="hxt"><table><thead><tr><th>Hora</th><th class="n">Viajes</th><th class="n">TM</th><th class="n">Acumulado</th></tr></thead><tbody>` +
        filas
          .slice()
          .reverse()
          .map(x => {
            const g = gt(x.h),
              curso = x.h + HORA > ultimo;
            return `<tr class="${x.n ? "" : "cero"}${x === mejor ? " top" : ""}"><td>${variosDias ? `<small>${esc(diaCorto(g.dia))}</small> ` : ""}${pad(g.h)}:00–${pad((g.h + 1) % 24)}:00${curso ? " <em>en curso</em>" : ""}</td><td class="n">${nf.format(x.n)}</td><td class="n"><b>${esc(ntm.format(x.tm))}</b></td><td class="n">${esc(ntm.format(x.ac))}</td></tr>`;
          })
          .join("") +
        `</tbody><tfoot><tr><td>Total · ${nf.format(horas.length)} h</td><td class="n">${nf.format(salH.length)}</td><td class="n"><b>${esc(ntm.format(acum - antes))}</b></td><td class="n"></td></tr></tfoot></table></div>`
      );
    })();
  // 3. Avance acumulado contra el total del buque
  let ac = 0;
  const pts = [[E.ini, 0, null]];
  for (const v of sal) pts.push([v.hora, (ac += v.tm), v]);
  const W = 1000,
    Hh = 260,
    tA = E.ini,
    tB = Math.max(E.fin, E.ini + HORA),
    yMax = Math.max(T.asig || ac, ac) * 1.05,
    X = t => ((t - tA) / (tB - tA)) * W,
    Y = v => Hh - (v / yMax) * Hh;
  const linea = pts.map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(""),
    area = linea + `L${X(pts[pts.length - 1][0]).toFixed(1)},${Hh}L0,${Hh}Z`;
  const marcas = [0, 0.25, 0.5, 0.75, 1].map(f => tA + f * (tB - tA));
  $("#exAcumNota").textContent = `${ntm.format(ac)} de ${ntm.format(T.asig)} TM`;
  $("#exAcum").innerHTML =
    `<div class="exline"><svg viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none" aria-label="Avance acumulado">` +
    (T.asig
      ? `<line x1="0" x2="${W}" y1="${Y(T.asig)}" y2="${Y(T.asig)}" class="meta" vector-effect="non-scaling-stroke"/>`
      : "") +
    `<path d="${area}" class="ar"/><path d="${linea}" class="ln" vector-effect="non-scaling-stroke"/></svg>` +
    (T.asig ? `<em style="top:${(Y(T.asig) / Hh) * 100}%">Total ${ntm.format(T.asig)} TM</em>` : "") +
    `<div class="exguia" hidden><b></b></div><div class="exhit" aria-label="Pasa el dedo por la línea para ver cada salida"></div></div><div class="exeje">${marcas.map(t => `<span>${esc(hm(t))}</span>`).join("")}</div>`;
  ACUM = pts.slice(1).map(p => ({
    x: (X(p[0]) / W) * 100,
    y: (Y(p[1]) / Hh) * 100,
    tip: `<b>${esc(diaHora(p[0]))}</b><div class='tt'>${esc(ntm.format(p[1]))} TM acumuladas · ${esc(nf1.format(T.asig ? (p[1] / T.asig) * 100 : 0))}%</div><ul><li><span>Salió</span><b>${esc(conNum(p[2].placa) || "—")}</b><em>${esc(ntm.format(p[2].tm))}</em></li></ul>${p[2].piloto ? `<small>${esc(p[2].piloto)} · ${esc(p[2].transporte || "")}</small>` : ""}`,
  }));
  // 4. Por bodega y por proveedor
  const bods = bodegas().filter(b => !b.sinCarga && b.tot > 0);
  const barra = (nombre, d, tot, extra = "") => {
    const pc = tot ? Math.min(1, d / tot) : 0;
    return `<div class="exr" data-tip="<b>${esc(nombre)}</b><br>${esc(ntm.format(d))} de ${esc(ntm.format(tot))} TM${extra}"><span>${esc(nombre)}</span><div class="exbar"><i style="width:${pc * 100}%"></i></div><b>${esc(nf1.format(pc * 100))}%</b><small>${esc(ntm.format(d))} / ${esc(ntm.format(tot))} TM</small></div>`;
  };
  $("#exBod").innerHTML = bods.length
    ? bods.map(b => barra(`Bodega ${b.b}`, b.desc, b.tot, `<br>quedan ${esc(ntm.format(b.rest))} TM`)).join("")
    : `<p class="exnota">Sin bodegas con producto.</p>`;
  const provs = S.proveedores.filter(p => num(p.asignado) || num(p.descargado));
  $("#exProv").innerHTML = provs.length
    ? provs
        .map(p =>
          barra(
            p.nombre.trim() || "Proveedor",
            num(p.descargado),
            num(p.asignado) || T.asig,
            `<br>${esc(prod(p.prod).nombre)} · ${nf.format(num(p.despachadas))} viajes`
          )
        )
        .join("")
    : `<p class="exnota">Sin proveedores.</p>`;
  // 5. Mapa de calor: cada día en 4 turnos de 6 horas (TM por hora), con hora pico y turno más fuerte
  // Cada día va de 06:00 a 06:00 del día siguiente: la madrugada (hasta el amanecer) se cuenta con el día anterior
  const opDia = t => gt(t - 6 * HORA).dia,
    sigDia = d => gt(Date.parse(d + "T12:00:00Z") + 24 * HORA).dia;
  const diasC = [...new Set(sal.map(v => opDia(v.hora)))].sort().reverse();
  if (fCalor == null || (fCalor && !diasC.includes(fCalor)))
    fCalor = diasC.includes(opDia(Date.now())) ? opDia(Date.now()) : diasC[0] || "";
  const salC = fCalor ? sal.filter(v => opDia(v.hora) === fCalor) : sal;
  if ($("#exCalorF")) $("#exCalorF").innerHTML = "";
  // Botones de fecha justo arriba de la lista: tocás una fecha y sale solo ese día
  const chipsC = diasC.length
    ? `<div class="fdia hmfd" role="group" aria-label="Fecha">${diasC
        .map(
          d =>
            `<button type="button" data-cd="${esc(d)}"${d === fCalor ? ' class="on"' : ""} aria-pressed="${d === fCalor}">${esc(d === opDia(Date.now()) ? "Hoy " + diaCorto(d) : diaCorto(d))}</button>`
        )
        .join(
          ""
        )}<button type="button" data-cd=""${fCalor ? "" : ' class="on"'} aria-pressed="${!fCalor}">Todos</button></div>`
    : "";
  const celdas = {};
  for (const v of salC) {
    const g = gt(v.hora),
      k = opDia(v.hora) + "|" + g.h;
    const c = celdas[k] || (celdas[k] = { tm: 0, n: 0, vs: [] });
    c.tm += v.tm;
    c.n++;
    c.vs.push(v);
  }
  const TURNOS = [
    ["Mañana", 6, "alba"],
    ["Tarde", 12, "sol"],
    ["Noche", 18, "luna"],
    ["Madrugada", 0, "luna"],
  ];
  const ICO = {
    luna: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
    alba: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 18h16M7 18a5 5 0 0 1 10 0M12 6v3M5.6 10.6l1.8 1.4M18.4 10.6l-1.8 1.4"/></svg>',
    sol: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  };
  const dias = [...new Set(salC.map(v => opDia(v.hora)))].sort().reverse(),
    lista = Object.entries(celdas),
    mxC = Math.max(...lista.map(([, c]) => c.tm), 1),
    pico = lista.reduce((a, x) => (!a || x[1].tm > a[1].tm ? x : a), null);
  const porTurno = TURNOS.map(([n, h0]) => ({
    n,
    tm: lista.filter(([k]) => Math.floor(+k.split("|")[1] / 6) === h0 / 6).reduce((a, [, c]) => a + c.tm, 0),
  }));
  const fuerte = porTurno.reduce((a, x) => (x.tm > a.tm ? x : a), porTurno[0]),
    totTM = porTurno.reduce((a, x) => a + x.tm, 0),
    hAct = lista.length,
    ahora = gt(Date.now());
  const rango = h => `${pad(h)}:00–${pad((h + 1) % 24)}:00`;
  $("#exCalor").innerHTML = sal.length
    ? chipsC +
      `<div class="hmres">` +
      `<div class="hmk pico"><small>Hora pico</small><b>${esc(rango(+pico[0].split("|")[1]))}</b><span>${esc(ntm.format(pico[1].tm))} TM · ${pico[1].n} viaje${pico[1].n === 1 ? "" : "s"}${dias.length > 1 ? ` · ${esc(diaCorto(+pico[0].split("|")[1] < 6 ? sigDia(pico[0].split("|")[0]) : pico[0].split("|")[0]))}` : ""}</span></div>` +
      `<div class="hmk"><small>Turno más fuerte</small><b>${esc(fuerte.n)}</b><span>${esc(ntm.format(fuerte.tm))} TM · ${esc(nf1.format(totTM ? (fuerte.tm / totTM) * 100 : 0))}% del total</span></div>` +
      (() => {
        const Tr = totales();
        return Tr.ritmo1H != null
          ? `<div class="hmk"><small>Ritmo última hora</small><b>${esc(nf.format(Tr.ritmo1))} TM/h</b><span>${esc(rango(gt(Tr.ritmo1H - 3600e3).h))}</span></div>`
          : "";
      })() +
      `<div class="hmk"><small>Horas con descarga</small><b>${nf.format(hAct)} h</b><span>promedio ${esc(ntm.format(totTM / Math.max(1, hAct)))} TM por hora activa</span></div>` +
      `</div>` +
      dias
        .map(d => {
          const tmD = lista.filter(([k]) => k.startsWith(d)).reduce((a, [, c]) => a + c.tm, 0),
            nD = lista.filter(([k]) => k.startsWith(d)).reduce((a, [, c]) => a + c.n, 0);
          return (
            `<div class="hmdia"><div class="hmcab"><b>${esc(diaCorto(d))}</b><span>06:00 a 06:00 del ${esc(diaCorto(sigDia(d)))} · ${esc(ntm.format(tmD))} TM · ${nf.format(nD)} viajes</span></div><div class="hmgrid">` +
            TURNOS.map(([nom, h0, ico]) => {
              let tmT = 0;
              const cs = Array.from({ length: 6 }, (_, j) => {
                const h = h0 + j,
                  k = d + "|" + h,
                  c = celdas[k];
                if (c) tmT += c.tm;
                const f = c ? 0.12 + 0.88 * (c.tm / mxC) : 0,
                  esPico = pico && k === pico[0],
                  esAhora = d === opDia(Date.now()) && h === ahora.h,
                  dReal = h < 6 ? sigDia(d) : d;
                const tip = `<b>${esc(diaCorto(dReal))} · ${esc(rango(h))}</b><div class='tt'>${c ? `${esc(ntm.format(c.tm))} TM · ${c.n} viaje${c.n === 1 ? "" : "s"}${esPico ? " · hora pico" : ""}` : "Sin viajes en esta hora"}</div>${c ? detalle(c.vs) : ""}`;
                return `<i class="hmc${c ? (f > 0.62 ? " on alto" : " on") : ""}${esPico ? " pico" : ""}${esAhora ? " ahora" : ""}" style="--f:${f.toFixed(3)};--j:${j}" data-tip="${esc(tip)}"><small>${pad(h)}:00</small>${c ? `<b>${esc(ntm.format(c.tm))}</b>` : ""}</i>`;
              }).join("");
              return `<div class="hmt"><span class="hmi ${ico}">${ICO[ico]}</span><b>${esc(nom)}</b><small>${h0 ? `${pad(h0)}–${pad(h0 + 6 === 24 ? 24 : h0 + 6)} h` : `00–06 h del ${esc(diaCorto(sigDia(d)))}`}</small><em>${tmT ? esc(ntm.format(tmT)) + " TM" : "—"}</em></div>${cs}`;
            }).join("") +
            `</div></div>`
          );
        })
        .join("") +
      `<div class="exleg hmleg"><span>Menos TM</span><i></i><span>Más TM (${esc(ntm.format(mxC))} TM en una hora)</span><span class="hmlp"><i></i>Hora pico</span>${dias.includes(opDia(Date.now())) ? `<span class="hmlp ya"><i></i>Hora actual</span>` : ""}</div>`
    : `<p class="exnota">Todavía no hay viajes para el mapa de calor.</p>`;
  // 6. Vueltas por unidad por día
  const U = unidades(),
    porU = {};
  for (const v of sal) {
    const k = norm(v.placa) || norm(v.piloto);
    const u = porU[k] || (porU[k] = { placa: v.placa, piloto: v.piloto, tr: v.transporte, dias: {}, tm: 0, n: 0 });
    const g = gt(v.hora).dia;
    u.dias[g] = (u.dias[g] || 0) + 1;
    u.tm += v.tm;
    u.n++;
  }
  const uLista = Object.values(porU).sort((a, b) => b.n - a.n || b.tm - a.tm),
    diasAsc = dias.slice().reverse();
  const vu = k => (U.lista.find(x => norm(x.placa) === k) || {}).vuelta || 0;
  const pil = u => {
    const x = U.lista.find(y => norm(y.placa) === norm(u.placa));
    return (x && x.piloto) || u.piloto || "—";
  };
  // Tarjetas por transporte: cada unidad con sus vueltas; la tabla completa queda abajo, plegada
  const grT = {};
  for (const u of uLista) {
    const t = String(u.tr || "—").trim();
    (grT[t] || (grT[t] = [])).push(u);
  }
  const mxN = Math.max(1, ...uLista.map(u => u.n));
  const tarjetas = Object.entries(grT)
    .map(([t, us]) => ({ t, us, n: us.reduce((a, u) => a + u.n, 0), tm: us.reduce((a, u) => a + u.tm, 0) }))
    .sort((a, b) => b.tm - a.tm)
    .map(
      g =>
        `<section class="vgr"><header><span class="sw" style="background:${colorTrans(g.t)}"></span><b>${esc(titulo(g.t))}</b><span class="vgd"><span><b>${g.us.length}</b> unidades</span><span><b>${nf.format(g.n)}</b> vueltas</span><span><b>${esc(ntm.format(g.tm))}</b> TM</span></span></header><div class="vgrid">${g.us
          .map(u => {
            const v = vu(norm(u.placa));
            return `<button type="button" class="vu" data-k="${esc(norm(u.placa) || norm(u.piloto))}"><span class="vuh">${numHtml(u.placa)}<b>${esc(u.placa || "—")}</b></span><small class="vup">${pil(u) === "—" ? "Sin piloto en el listado" : esc(titulo(pil(u)))}</small><span class="vun"><b>${u.n}</b><small>${u.n === 1 ? "vuelta" : "vueltas"}</small></span><i class="vubar" style="--w:${(u.n / mxN) * 100}%"></i><span class="vuf"><span>${esc(ntm.format(u.tm))} TM</span><span>${v ? "vuelta " + esc(dur(v)) : "—"}</span></span></button>`;
          })
          .join("")}</div></section>`
    )
    .join("");
  $("#exVueltas").innerHTML =
    tarjetas +
    `<details class="vtab"><summary>Ver tabla completa por día</summary><div class="scroll"><table class="extab"><thead><tr><th>Unidad</th><th>Piloto</th>${diasAsc.map(d => `<th class="n">${esc(diaCorto(d))}</th>`).join("")}<th class="n">Viajes</th><th class="n">Total TM</th><th class="n">TM por viaje</th><th class="n">Vuelta prom.</th></tr></thead><tbody>` +
    uLista
      .map(
        u =>
          `<tr><td class="pl">${numHtml(u.placa)}${esc(u.placa || "—")}</td><td>${esc(pil(u))}</td>${diasAsc.map(d => `<td class="n">${u.dias[d] || "·"}</td>`).join("")}<td class="n"><b>${u.n}</b></td><td class="n">${esc(ntm.format(u.tm))}</td><td class="n">${esc(nf2.format(u.tm / u.n))}</td><td class="n">${vu(norm(u.placa)) ? esc(dur(vu(norm(u.placa)))) : "—"}</td></tr>`
      )
      .join("") +
    `</tbody><tfoot><tr><td colspan="2">Total</td>${diasAsc.map(d => `<td class="n">${sal.filter(v => gt(v.hora).dia === d).length}</td>`).join("")}<td class="n"><b>${sal.length}</b></td><td class="n">${esc(ntm.format(T.desc))}</td><td class="n">${esc(nf2.format(prom))}</td><td class="n">${U.vuelta ? esc(dur(U.vuelta)) : "—"}</td></tr></tfoot></table></div></details>`;
  const exV = $("#exVueltas");
  if (!exV.dataset.fic) {
    exV.dataset.fic = "1";
    exV.addEventListener("click", e => {
      const b = e.target.closest("button.vu");
      if (b) fichaUnidad(b.dataset.k);
    });
  }
  renderFlotaComp(sal);
  renderTurnos(sal);
  renderDemoras(E);
  renderComparar();
}
// ---------- Flota: con cuántas unidades empezó y terminó cada transporte ----------
// Inicio = unidades que salieron en las primeras 4 h de la operación.
// Final = unidades que salieron en las últimas 4 h (hasta el último viaje del arrastre).
function renderFlotaComp(sal) {
  const box = $("#exFlota");
  if (!box) return;
  if (!sal.length) {
    box.innerHTML = `<p class="exnota">Todavía no hay viajes para comparar.</p>`;
    return;
  }
  const VENT = 4 * HORA,
    t0 = Math.min(...sal.map(v => v.hora)),
    t1 = Math.max(...sal.map(v => v.hora)),
    corta = t1 - t0 < 2 * VENT; // operación corta: se parte a la mitad para no contar dos veces lo mismo
  const finIni = corta ? t0 + (t1 - t0) / 2 : t0 + VENT,
    iniFin = corta ? finIni : t1 - VENT;
  const porT = {};
  for (const v of sal) {
    const t = String(v.transporte || "—").trim(),
      k = norm(v.placa) || norm(v.piloto),
      o = porT[t] || (porT[t] = { t, ini: new Map(), fin: new Map(), todas: new Map() });
    const u = { placa: v.placa, piloto: v.piloto };
    o.todas.set(k, u);
    if (v.hora < finIni || (corta && v.hora === finIni)) o.ini.set(k, u);
    if (v.hora >= iniFin) o.fin.set(k, u);
  }
  const lista = Object.values(porT).sort((a, b) => b.todas.size - a.todas.size);
  const nom = u => conNum(u.placa) || u.piloto || "—";
  const chips = (m, cls) =>
    m.length
      ? m
          .map(
            u =>
              `<button type="button" class="fc ${cls}" data-k="${esc(norm(u.placa) || norm(u.piloto))}" title="Ver la ficha de la unidad">${esc(nom(u))}</button>`
          )
          .join("")
      : `<span class="fc nada">Ninguna</span>`;
  const tot = { ini: 0, fin: 0, todas: 0 };
  const filas = lista
    .map(o => {
      const salieron = [...o.ini].filter(([k]) => !o.fin.has(k)).map(([, u]) => u),
        entraron = [...o.fin].filter(([k]) => !o.ini.has(k)).map(([, u]) => u),
        d = o.fin.size - o.ini.size;
      tot.ini += o.ini.size;
      tot.fin += o.fin.size;
      tot.todas += o.todas.size;
      const mx = Math.max(o.ini.size, o.fin.size, 1);
      return `<div class="fcrow">
        <div class="fct"><span class="sw" style="background:${colorTrans(o.t)}"></span><b>${esc(o.t)}</b><small>${nf.format(o.todas.size)} unidades trabajaron en total</small></div>
        <div class="fcbars">
          <div><span>Empezó</span><i style="--w:${(o.ini.size / mx) * 100}%"></i><b>${o.ini.size}</b></div>
          <div class="f"><span>Terminó</span><i style="--w:${(o.fin.size / mx) * 100}%"></i><b>${o.fin.size}</b></div>
        </div>
        <div class="fcd ${d > 0 ? "sube" : d < 0 ? "baja" : ""}">${d > 0 ? "▲ +" + d : d < 0 ? "▼ " + d : "= 0"}<small>${d > 0 ? "entraron más" : d < 0 ? "salieron" : "igual"}</small></div>
        <div class="fcl"><div><small>Ya no salieron al final</small>${chips(salieron, "out")}</div><div><small>Entraron después</small>${chips(entraron, "in")}</div></div>
      </div>`;
    })
    .join("");
  if (!box.dataset.fic) {
    box.dataset.fic = "1";
    box.addEventListener("click", e => {
      const b = e.target.closest("button.fc[data-k]");
      if (b) fichaUnidad(b.dataset.k);
    });
  }
  box.innerHTML =
    `<div class="fcres"><div class="exk"><span>Empezaron</span><b>${nf.format(tot.ini)}</b><small>${esc(corta ? "primera mitad de la operación" : "primeras 4 h")} · desde ${esc(hm(t0))}</small></div>` +
    `<div class="exk"><span>Terminaron</span><b>${nf.format(tot.fin)}</b><small>${esc(corta ? "segunda mitad" : "últimas 4 h")} · hasta ${esc(hm(t1))}</small></div>` +
    `<div class="exk"><span>Trabajaron en total</span><b>${nf.format(tot.todas)}</b><small>unidades distintas de tus listados</small></div></div>` +
    filas;
}
// ---------- Demoras ----------
function renderDemoras(E) {
  const lista = (S.demoras || []).slice().sort((a, b) => new Date(b.ini) - new Date(a.ini));
  const pc = E.ventana ? E.parado / E.ventana : 0;
  $("#exDemK").innerHTML = [
    ["Tiempo no operado", dur(E.parado), "intervalos unidos, sin contar doble"],
    ["Horas operadas", dur(E.operadas), `de ${dur(E.ventana)} desde el inicio de la operación hasta el último camión`],
    ["Impacto", `${nf1.format(pc * 100)}%`, "del tiempo de operación"],
  ]
    .map(([l, v, s]) => `<div class="exk"><span>${esc(l)}</span><b>${esc(v)}</b><small>${esc(s)}</small></div>`)
    .join("");
  const porM = {};
  for (const d of lista) {
    const ms = Math.max(0, new Date(d.fin) - new Date(d.ini));
    porM[d.motivo] = (porM[d.motivo] || 0) + ms;
  }
  const mxM = Math.max(...Object.values(porM), 1);
  $("#exMot").innerHTML = MOTIVOS.map(
    m =>
      `<div class="exr"><span>${esc(m)}</span><div class="exbar acc"><i style="width:${((porM[m] || 0) / mxM) * 100}%"></i></div><b>${esc(nf2.format((porM[m] || 0) / HORA))} h</b></div>`
  ).join("");
  const fmt = v => (v ? diaHora(new Date(v).getTime()) : "—");
  $("#exDemL").innerHTML = lista.length
    ? `<div class="scroll"><table class="extab"><thead><tr><th>Motivo</th><th>Inicio</th><th>Fin</th><th class="n">Duración</th><th>Observación</th><th class="adm"></th></tr></thead><tbody>${lista
        .map(
          d =>
            `<tr><td>${esc(d.motivo)}</td><td>${esc(fmt(d.ini))}</td><td>${esc(fmt(d.fin))}</td><td class="n">${esc(dur(Math.max(0, new Date(d.fin) - new Date(d.ini))))}</td><td>${esc(d.obs || "—")}</td><td class="adm"><button type="button" class="exdel" data-borrar="${esc(d.id)}" aria-label="Borrar demora">Borrar</button></td></tr>`
        )
        .join("")}</tbody></table></div>`
    : `<p class="exnota">Sin demoras registradas.</p>`;
}
$("#exDemForm").addEventListener("submit", e => {
  e.preventDefault();
  const f = e.target,
    ini = f.ini.value,
    fin = f.fin.value;
  if (!ini || !fin || new Date(fin) <= new Date(ini)) return toast("Pon inicio y fin (el fin después del inicio).");
  S.demoras = S.demoras || [];
  S.demoras.push({ id: uid(), motivo: f.motivo.value, ini, fin, obs: f.obs.value.trim() });
  f.reset();
  cambio(true);
  toast("Demora guardada");
});
$("#exDemL").addEventListener("click", e => {
  const b = e.target.closest("[data-borrar]");
  if (!b) return;
  S.demoras = (S.demoras || []).filter(d => d.id !== b.dataset.borrar);
  cambio(true);
  toast("Demora borrada");
});
$("#exDemForm").motivo.innerHTML = MOTIVOS.map(m => `<option>${esc(m)}</option>`).join("");

// ---------- Comparar este buque contra los anteriores ----------
// Las mismas cuentas para todos: ritmo = TM ÷ horas del inicio al último viaje;
// TM/h operada descuenta las demoras registradas (sin contar dos veces la misma parada).
function metricasBuque(R, datos) {
  const dem = unirIntervalos(
    ((datos && datos.demoras) || []).map(d => [
      Math.max(new Date(d.ini).getTime(), R.inicio),
      Math.min(new Date(d.fin).getTime(), R.fin),
    ])
  );
  const parado = dem.reduce((a, x) => a + (x[1] - x[0]), 0),
    horas = R.horas || 0,
    oper = Math.max(0, horas - parado / HORA);
  return {
    nombre: R.nombre,
    sub: [R.viaje, fechaCorta(R.inicio)].filter(Boolean).join(" · "),
    tm: R.desc || 0,
    viajes: R.viajes || 0,
    prom: R.viajes ? R.desc / R.viajes : 0,
    horas,
    ritmo: R.ritmo || 0,
    oper: oper > 0.25 ? R.desc / oper : 0,
    parado,
  };
}
function renderComparar() {
  const el = $("#exComp");
  if (!el) return;
  const H = (S.historial || []).filter(h => h.resumen && !h.ejemplo).sort((a, b) => b.cerrado - a.cerrado);
  const act = { ...metricasBuque(resumenActual(), S), actual: true };
  const ant = H.map(h => metricasBuque(h.resumen, h.datos));
  if (!ant.length) {
    el.innerHTML = `<div class="excomp-vacio"><b>Todavía no hay buques anteriores para comparar</b><span>Al terminar este buque, dale <em>Terminar buque y guardar</em> en la pestaña Avance. Desde el siguiente buque, aquí vas a ver ritmo, TM por hora operada, promedio por viaje y demoras de cada uno, lado a lado.</span></div>`;
    return;
  }
  const media = k => ant.reduce((a, x) => a + x[k], 0) / ant.length;
  const comp = (k, mejorAlto = true) => {
    const m = media(k);
    if (!m || !act[k]) return "";
    const d = (act[k] / m - 1) * 100,
      bien = mejorAlto ? d >= 0 : d <= 0;
    return `<em class="${bien ? "ok" : "mal"}">${d >= 0 ? "▲" : "▼"} ${nf.format(Math.abs(d))}% contra el promedio</em>`;
  };
  const tiles = [
    ["Ritmo", `${nf.format(act.ritmo)} TM/h`, comp("ritmo"), `promedio anterior ${nf.format(media("ritmo"))} TM/h`],
    [
      "TM por hora operada",
      act.oper ? `${nf.format(act.oper)} TM/h` : "—",
      comp("oper"),
      `promedio anterior ${nf.format(media("oper"))} TM/h`,
    ],
    [
      "Promedio por viaje",
      `${ntm.format(act.prom)} TM`,
      comp("prom"),
      `promedio anterior ${ntm.format(media("prom"))} TM`,
    ],
    [
      "Tiempo no operado",
      act.parado ? dur(act.parado) : "Sin demoras",
      comp("parado", false),
      `promedio anterior ${dur(media("parado"))}`,
    ],
  ];
  const filas = [act, ...ant],
    mx = Math.max(1, ...filas.map(x => x.ritmo));
  el.innerHTML =
    `<div class="exkpis c4">${tiles.map(([l, v, c, s]) => `<div class="exk"><span>${esc(l)}</span><b>${esc(v)}</b>${c}<small>${esc(s)}</small></div>`).join("")}</div>` +
    `<div class="scroll"><table class="extab excomp"><thead><tr><th>Buque</th><th class="n">TM</th><th class="n">Viajes</th><th class="n">TM por viaje</th><th class="n">Duración</th><th class="n">Demoras</th><th class="n">TM/h operada</th><th>Ritmo</th></tr></thead><tbody>${filas
      .map(
        x =>
          `<tr${x.actual ? ' class="act"' : ""}><td><b>${esc(x.nombre)}</b>${x.actual ? ' <span class="exnow">Este buque</span>' : ""}<small>${esc(x.sub)}</small></td><td class="n">${esc(ntm.format(x.tm))}</td><td class="n">${esc(nf.format(x.viajes))}</td><td class="n">${esc(ntm.format(x.prom))}</td><td class="n">${esc(x.horas ? dur(x.horas * HORA) : "—")}</td><td class="n">${esc(x.parado ? dur(x.parado) : "—")}</td><td class="n">${esc(x.oper ? nf.format(x.oper) : "—")}</td><td><div class="exrit"><i style="width:${(x.ritmo / mx) * 100}%"></i><b>${esc(nf.format(x.ritmo))} TM/h</b></div></td></tr>`
      )
      .join("")}</tbody></table></div>`;
}

// ---------- Ranking de la operación: transportes y unidades que más sacaron ----------
function renderRanking() {
  const sal = todos();
  const porT = {},
    porU = {};
  for (const v of sal) {
    const t = v.transporte || "Sin transporte",
      o = porT[t] || (porT[t] = { t, n: 0, tm: 0, u: new Set(), ult: 0 });
    o.n++;
    o.tm += v.tm;
    o.u.add(norm(v.placa) || norm(v.piloto));
    o.ult = Math.max(o.ult, v.hora);
    const k = norm(v.placa) || norm(v.piloto),
      u = porU[k] || (porU[k] = { placa: v.placa, piloto: v.piloto, t, n: 0, tm: 0 });
    u.n++;
    u.tm += v.tm;
  }
  const tot = sal.reduce((a, v) => a + v.tm, 0) || 1;
  const T = Object.values(porT).sort((a, b) => b.tm - a.tm),
    U = Object.values(porU)
      .sort((a, b) => b.tm - a.tm)
      .slice(0, 5);
  const puesto = i => `<i class="rkn p${i + 1}">${i + 1}</i>`;
  const html = sal.length
    ? `<div class="rkcol"><h3>Transportes</h3>${T.map(
        (o, i) =>
          `<div class="rkf${i ? "" : " lider"}" data-t="${esc(o.t)}" role="button" tabindex="0" data-tip="${esc(`<b>${esc(o.t)}</b><div class='tt'>${esc(ntm.format(o.tm))} TM · ${o.n} viajes</div><ul><li><span>Unidades</span><b></b><em>${o.u.size}</em></li><li><span>Promedio por unidad</span><b></b><em>${esc(ntm.format(o.tm / o.u.size))} TM</em></li><li><span>Promedio por viaje</span><b></b><em>${esc(ntm.format(o.tm / o.n))} TM</em></li></ul><small>Último viaje ${esc(hm(o.ult))}</small>`)}">${puesto(i)}<div class="rkd"><b><span class="sw" style="background:${colorTrans(o.t)}"></span>${esc(o.t)}${i ? "" : `<em class="rkl">Líder</em>`}</b><small>${nf.format(o.n)} viajes · ${nf.format(o.u.size)} unidades · ${esc(nf1.format((o.tm / tot) * 100))}% del total</small><div class="rkb"><i style="width:${(o.tm / T[0].tm) * 100}%"></i></div></div><strong>${esc(ntm.format(o.tm))}<small> TM</small></strong></div>`
      ).join("")}</div><div class="rkcol"><h3>Unidades que más sacaron</h3>${U.map(
        (u, i) =>
          `<div class="rkf${i ? "" : " lider"}" data-k="${esc(norm(u.placa) || norm(u.piloto))}" role="button" tabindex="0" data-tip="${esc(`<b>${esc(conNum(u.placa) || "—")}</b><div class='tt'>${esc(u.piloto || "")}</div><ul><li><span>Viajes</span><b></b><em>${u.n}</em></li><li><span>Total sacado</span><b></b><em>${esc(ntm.format(u.tm))} TM</em></li><li><span>Promedio por viaje</span><b></b><em>${esc(ntm.format(u.tm / u.n))} TM</em></li></ul><small>${esc(u.t)}</small>`)}">${puesto(i)}<div class="rkd"><b>${esc(conNum(u.placa) || "—")}${i ? "" : `<em class="rkl">Líder</em>`}</b><small>${esc(u.piloto || "—")} · ${nf.format(u.n)} viajes</small><div class="rkb"><i style="width:${(u.tm / U[0].tm) * 100}%"></i></div></div><strong>${esc(ntm.format(u.tm))}<small> TM</small></strong></div>`
      ).join("")}</div>`
    : `<p class="exnota">Pega el arrastre para ver quién va adelante.</p>`;
  for (const id of ["#rk", "#rk2"]) {
    const el = $(id);
    if (el) {
      el.innerHTML = html;
      // Con pocos transportes, las unidades usan el ancho completo en dos columnas
      el.classList.toggle("rk1", T.length <= 2);
    }
  }
  tipEjecutivo();
}

// ---------- Merma: plano de carga contra lo que pesó la báscula ----------
// No cambia ningún dato: solo compara y señala de dónde puede venir la diferencia.
function renderMerma(T) {
  const box = $("#exMerma");
  if (!box) return;
  // La merma solo se enseña en un buque terminado; mientras descarga no hay merma
  const card = box.closest(".card");
  if (card) card.hidden = !S.buque.terminado;
  if (!S.buque.terminado) {
    box.innerHTML = "";
    return;
  }
  const plan = T.asig;
  // Viajes de tus transportes (todo lo que la báscula pesó para ellos, estén o no en el listado)
  const tuyos = todoArrastre().filter(v => listaDeTransporte(v.trArr || v.transporte) >= 0 || !hayListados());
  const pesado = tuyos.reduce((a, v) => a + v.tm, 0),
    contado = todos().reduce((a, v) => a + v.tm, 0),
    sinContar = placasNuevas(),
    tmSin = sinContar.reduce((a, o) => a + o.tm, 0);
  // Viajes que faltan en lo pegado: el Saldo Acum. del arrastre sube más que el peso del viaje
  const conS = (S.viajes || []).filter(v => v.saldo != null && v.tm > 0).sort((a, b) => a.saldo - b.saldo);
  let hueco = 0,
    nHueco = 0;
  for (let i = 1; i < conS.length; i++) {
    const d = conS[i].saldo - conS[i - 1].saldo - conS[i].tm;
    if (d > 0.05) {
      hueco += d;
      nHueco++;
    }
  }
  const of = T.oficial ? num(T.oficial.tm) : 0,
    base = Math.max(pesado, of),
    dif = plan - base,
    pct = plan ? (dif / plan) * 100 : 0,
    ultima = T.ultima || 0,
    parado = ultima && Date.now() - ultima > 3 * HORA,
    terminado = plan && dif <= 0;
  const fila = (ok, t, d) =>
    `<div class="mmf ${ok ? "ok" : "mal"}"><i>${ok ? "✓" : "!"}</i><div><b>${t}</b><span>${d}</span></div></div>`;
  const estado = S.buque.terminado
    ? "Descarga terminada: esta es la merma del buque."
    : terminado
      ? "La báscula ya pasó el plano: no hay merma."
      : parado
        ? "Sin viajes en las últimas 3 h: si ya se terminó, esta es la merma del buque."
        : "La descarga sigue: por ahora esto es lo que falta. La merma real se sabe al terminar.";
  box.innerHTML =
    `<div class="hmres">` +
    `<div class="hmk"><small>Plano de carga</small><b>${esc(ntm.format(plan))} TM</b><span>lo manifestado</span></div>` +
    `<div class="hmk"><small>Pesado en báscula</small><b>${esc(ntm.format(base))} TM</b><span>${of > pesado ? "según el reporte del puerto" : `${nf.format(tuyos.length)} viajes del arrastre`}</span></div>` +
    `<div class="hmk pico"><small>${terminado ? "Sobrante" : parado || S.buque.terminado ? "Merma" : "Diferencia hoy"}</small><b>${esc(ntm.format(Math.abs(dif)))} TM</b><span>${esc(nf1.format(Math.abs(pct)))}% del plano</span></div>` +
    `</div>` +
    `<p class="note">${esc(estado)}</p>` +
    `<div class="mml">` +
    fila(
      !tmSin,
      tmSin
        ? `${esc(ntm.format(tmSin))} TM de tus transportes sin contar`
        : "Todas las placas de tus transportes cuentan",
      tmSin
        ? sinContar
            .slice(0, 6)
            .map(o => `${esc(o.placa)} (${o.n} viaje${o.n === 1 ? "" : "s"})`)
            .join(", ") + ". Agregalas al listado para que sumen."
        : "No hay placas del arrastre fuera de tus listados."
    ) +
    fila(
      !hueco,
      hueco ? `${esc(ntm.format(hueco))} TM que no están en lo pegado` : "No faltan viajes en el arrastre",
      hueco
        ? `El Saldo Acum. salta en ${nHueco} parte${nHueco === 1 ? "" : "s"}: pegá el arrastre completo.`
        : "El Saldo Acum. cuadra viaje por viaje."
    ) +
    fila(
      Math.abs(contado - pesado) < 0.05,
      `El tablero cuenta ${esc(ntm.format(contado))} TM`,
      Math.abs(contado - pesado) < 0.05
        ? "Igual a lo pesado para tus transportes."
        : `${esc(ntm.format(pesado - contado))} TM pesadas que el tablero no cuenta.`
    ) +
    `</div>` +
    `<p class="note">Para saber por qué se pierde lo que queda (humedad, polvo, residuo en bodegas, diferencia de básculas) hace falta el draft survey final y el peso recibido en destino. Con eso se puede separar la merma del buque de la del camino.</p>`;
}
