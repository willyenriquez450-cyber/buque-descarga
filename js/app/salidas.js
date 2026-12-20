// ---------- Salidas y regresos por día ----------
// Para los jefes: qué unidades se salieron de la operación (más de 4 h sin aparecer en el arrastre),
// cuáles regresaron y a qué hora, y cuáles ya no volvieron. Se puede ver hoy, ayer o anteayer.
let salDia = null,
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
          nSi
            ? `<button type="button" class="slver" aria-expanded="${salVerSi}"><b>${nSi}</b> ${salVerSi ? "esconder las que regresaron" : "ver las que regresaron"}</button>`
            : ""
        }</p>` +
        (grupos.length
          ? grupos
              .map(
                ([t, l]) =>
                  `<div class="slg"><div class="slt"><span class="sw" style="background:${colorTrans(t)}"></span><b>${esc(titulo(t))}</b></div><div class="slcs">${l
                    .sort((a, b) => a.salio - b.salio)
                    .map(chip)
                    .join("")}</div></div>`
              )
              .join("")
          : `<p class="note">Todas las unidades que se salieron ya regresaron.</p>`)
      : `<p class="note">Ese día ninguna unidad se salió de la operación por más de 4 h.</p>`);
}

$("#salHist").addEventListener("click", e => {
  const d = e.target.closest("[data-d]");
  if (d) {
    salDia = d.dataset.d;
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
