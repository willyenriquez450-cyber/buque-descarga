// ---------- Salidas y regresos por día ----------
// Para los jefes: qué unidades se salieron de la operación (más de 4 h sin aparecer en el arrastre),
// cuáles regresaron y a qué hora, y cuáles ya no volvieron. Se puede ver hoy, ayer o anteayer.
let salDia = null,
  salAbierto = false, // la lista va escondida; se abre con el botón
  salVerSi = false; // las que ya regresaron se esconden; se ven con el botón

function salidasPorDia() {
  const sal = todos();
  if (!sal.length) return { dias: [], ev: [] };
  const fin = Math.max(...sal.map(v => v.hora)),
    porU = {};
  for (const v of sal) {
    const k = norm(v.placa) || norm(v.piloto);
    (
      porU[k] || (porU[k] = { k, placa: v.placa, piloto: v.piloto, tr: String(v.transporte || "—").trim(), hs: [] })
    ).hs.push(v.hora);
  }
  const ev = [];
  for (const u of Object.values(porU)) {
    const hs = u.hs.sort((a, b) => a - b);
    for (let i = 0; i < hs.length; i++) {
      const sig = hs[i + 1];
      if (sig != null && sig - hs[i] > 4 * HORA) ev.push({ u, salio: hs[i], volvio: sig, n: i + 1 });
      else if (sig == null && fin - hs[i] > 4 * HORA) ev.push({ u, salio: hs[i], volvio: null, n: i + 1 });
    }
  }
  const dias = [...new Set(sal.map(v => gt(v.hora).dia))].sort().reverse();
  return { dias, ev };
}

function renderSalidas() {
  const box = $("#salHist");
  if (!box) return;
  const { dias, ev } = salidasPorDia();
  if (!dias.length) {
    box.innerHTML = "";
    renderCurvaUnidades(); // sin viajes en este buque, la gráfica también se limpia
    return;
  }
  if (!salDia || !dias.includes(salDia)) salDia = dias[0];
  const hoy = gt(Date.now()).dia,
    ayer = gt(Date.now() - 24 * HORA).dia;
  const nomDia = d => (d === hoy ? "Hoy" : d === ayer ? "Ayer" : diaCorto(d));
  const delDia = ev.filter(e => gt(e.salio).dia === salDia);
  const porT = {};
  for (const e of delDia) (porT[e.u.tr] || (porT[e.u.tr] = { no: [], si: [] }))[e.volvio ? "si" : "no"].push(e);
  const chip = e =>
    `<button type="button" class="slc ${e.volvio ? "si" : "no"}" data-k="${esc(e.u.k)}" title="Ver la ficha de la unidad"><b>${esc(conNum(e.u.placa) || e.u.piloto || "—")}</b><small>salió ${esc(hm(e.salio))} · ${e.n} ${e.n === 1 ? "viaje" : "viajes"}</small>${
      e.volvio
        ? `<small class="ok">regresó ${esc(diaHora(e.volvio))} · fuera ${esc(dur(e.volvio - e.salio))}</small>`
        : `<small class="mal">no regresó</small>`
    }</button>`;
  const nNo = delDia.filter(e => !e.volvio).length,
    nSi = delDia.length - nNo;
  // Solo las que no regresaron; las que ya regresaron quedan detrás del botón (no siguen alertando)
  const grupos = Object.entries(porT)
    .map(([t, g]) => [t, salVerSi ? [...g.no, ...g.si] : g.no])
    .filter(([, l]) => l.length)
    .sort((a, b) => b[1].length - a[1].length);
  box.innerHTML =
    `<div class="slhd"><h3>Salidas y regresos</h3><div class="sldias" role="group" aria-label="Día">${dias
      .slice(0, 7)
      .map(d => `<button type="button" data-d="${d}"${d === salDia ? ' class="on"' : ""}>${esc(nomDia(d))}</button>`)
      .join("")}</div></div>` +
    (delDia.length
      ? `<p class="slres"><span class="no"><b>${nNo}</b> no regresaron</span>${
          nSi && salAbierto
            ? `<button type="button" class="slver" aria-expanded="${salVerSi}"><b>${nSi}</b> ${salVerSi ? "esconder las que regresaron" : "ver las que regresaron"}</button>`
            : nSi
              ? `<span class="si"><b>${nSi}</b> regresaron</span>`
              : ""
        }</p>` +
        (!salAbierto
          ? ""
          : grupos.length
            ? grupos
                .map(
                  ([t, l]) =>
                    `<div class="slg"><div class="slt"><span class="sw" style="background:${colorTrans(t)}"></span><b>${esc(titulo(t))}</b></div><div class="slcs">${l
                      .sort((a, b) => a.salio - b.salio)
                      .map(chip)
                      .join("")}</div></div>`
                )
                .join("")
            : `<p class="note">Todas las unidades que se salieron ya regresaron.</p>`) +
        `<button type="button" class="slabre" aria-expanded="${salAbierto}">${salAbierto ? "Esconder la lista ▴" : "Ver la lista ▾"}</button>`
      : `<p class="note">Ese día ninguna unidad se salió de la operación por más de 4 h.</p>`);
  renderCurvaUnidades();
}

// Gráfica: cuántas unidades había en circuito cada hora (salieron en las 4 h antes del cierre de esa hora).
// Así se ve a qué hora fueron bajando las unidades. Al tocar una barra se ve cuántas había por transporte.
let ucSelH = null; // hora (ms) de la barra tocada; si no hay, se muestra la última

function renderCurvaUnidades() {
  const box = $("#ucHora");
  if (!box) return;
  const sal = todos();
  if (!sal.length) {
    box.innerHTML = `<p class="note">Todavía no hay viajes de este buque. La gráfica sale cuando pegués el arrastre.</p>`;
    return;
  }
  const ini = Math.min(...sal.map(v => v.hora)),
    fin = Math.max(...sal.map(v => v.hora)),
    h0 = Math.floor(ini / HORA) * HORA,
    horas = [];
  for (let h = h0; h <= fin && horas.length < 72; h += HORA) {
    const corte = Math.min(h + HORA, fin + 1),
      us = new Map(); // unidad -> transporte
    for (const v of sal)
      if (v.hora < corte && v.hora >= corte - 4 * HORA)
        us.set(norm(v.placa) || norm(v.piloto), String(v.transporte || "—").trim());
    const porT = {};
    for (const t of us.values()) porT[t] = (porT[t] || 0) + 1;
    horas.push({ h, n: us.size, porT });
  }
  const mx = Math.max(1, ...horas.map(x => x.n)),
    pico = horas.reduce((a, x) => (x.n > a.n ? x : a), horas[0]),
    ult = horas[horas.length - 1],
    cada = horas.length > 14 ? Math.ceil(horas.length / 10) : 1,
    muchas = horas.length > 14,
    cadaH = horas.length > 48 ? 12 : 6, // marcas del eje en horas redondas (00, 06, 12, 18)
    valle = horas.slice(horas.indexOf(pico)).reduce((a, x) => (x.n < a.n ? x : a), pico);
  let si = horas.findIndex(x => x.h === ucSelH);
  if (si < 0) si = horas.length - 1;
  const sel = horas[si],
    ant = si ? horas[si - 1] : null;
  const varTxt =
    ult.n < pico.n
      ? `bajaron ${nf.format(pico.n - ult.n)} desde el pico de ${nf.format(pico.n)} (${pad(gt(pico.h).h)}:00)`
      : `en el pico del día`;
  // Detalle por transporte de la hora elegida, con cuánto cambió contra la hora anterior
  const ts = [...new Set([...Object.keys(sel.porT), ...Object.keys(ant ? ant.porT : {})])]
    .map(t => ({ t, n: sel.porT[t] || 0, d: ant ? (sel.porT[t] || 0) - (ant.porT[t] || 0) : 0 }))
    .sort((a, b) => b.n - a.n || a.d - b.d);
  const mxT = Math.max(1, ...ts.map(o => o.n));
  const rango = `${pad(gt(sel.h).h)}:00–${pad((gt(sel.h).h + 1) % 24)}:00`;
  const detalle =
    `<div class="ucdet"><div class="ucdh"><b>${esc(rango)}</b><span>${nf.format(sel.n)} ${sel.n === 1 ? "unidad" : "unidades"}${
      ant && sel.n !== ant.n ? ` · ${sel.n < ant.n ? "bajaron" : "subieron"} ${Math.abs(sel.n - ant.n)}` : ""
    }</span></div>` +
    ts
      .map(
        o =>
          `<div class="uct${o.n ? "" : " cero"}"><span class="sw" style="background:${colorTrans(o.t)}"></span><b>${esc(
            titulo(o.t) || "Sin transporte"
          )}</b><i><s style="width:${(o.n / mxT) * 100}%;background:${colorTrans(o.t)}"></s></i><em>${nf.format(o.n)}</em>${
            o.d
              ? `<small class="${o.d < 0 ? "mal" : "ok"}">${o.d > 0 ? "+" : "−"}${Math.abs(o.d)}</small>`
              : `<small></small>`
          }</div>`
      )
      .join("") +
    `</div>`;
  box.innerHTML =
    `<p class="ucres"><b>${nf.format(ult.n)}</b> ahora · ${esc(varTxt)}</p>` +
    `<div class="ucbars${muchas ? " densa" : ""}" style="--n:${horas.length}">${horas
      .map((x, i) => {
        const prev = i ? horas[i - 1].n : x.n,
          baja = x.n < prev,
          hh = gt(x.h).h,
          // Con muchas horas solo se rotulan la elegida, el pico, el punto más bajo y la última, para que no se encimen
          rot = !muchas || i === si || x === pico || x === valle || i === horas.length - 1,
          eje = muchas ? hh % cadaH === 0 : !(i % cada);
        return `<button type="button" class="ucb${baja ? " baja" : ""}${i === si ? " on" : ""}" data-h="${x.h}" aria-pressed="${i === si}" title="${esc(`${pad(hh)}:00–${pad((hh + 1) % 24)}:00 · ${x.n} unidades${baja ? ` · bajaron ${prev - x.n}` : ""}`)}"><em${rot ? "" : ' class="oc"'}>${x.n}</em><i style="height:${(x.n / mx) * 100}%"></i><span>${eje ? pad(hh) + ":00" : ""}</span></button>`;
      })
      .join("")}</div>` +
    `<p class="note">Las barras rojas son las horas en que bajaron unidades. Tocá una barra para ver cuántas había por transporte.</p>` +
    detalle;
}

$("#ucHora").addEventListener("click", e => {
  const b = e.target.closest(".ucb[data-h]");
  if (!b) return;
  ucSelH = Number(b.dataset.h);
  renderCurvaUnidades();
});

$("#salHist").addEventListener("click", e => {
  const d = e.target.closest("[data-d]");
  if (d) {
    salDia = d.dataset.d;
    renderSalidas();
    return;
  }
  if (e.target.closest(".slabre")) {
    salAbierto = !salAbierto;
    renderSalidas();
    return;
  }
  if (e.target.closest(".slver")) {
    salVerSi = !salVerSi;
    renderSalidas();
    return;
  }
  const c = e.target.closest(".slc");
  if (c) fichaUnidad(c.dataset.k);
});
