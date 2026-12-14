// ---------- Salidas y regresos por día ----------
// Para los jefes: qué unidades se salieron de la operación (más de 4 h sin aparecer en el arrastre),
// cuáles regresaron y a qué hora, y cuáles ya no volvieron. Se puede ver hoy, ayer o anteayer.
let salDia = null;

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
  const grupos = Object.entries(porT).sort(
    (a, b) => b[1].no.length + b[1].si.length - (a[1].no.length + a[1].si.length)
  );
  const nNo = delDia.filter(e => !e.volvio).length,
    nSi = delDia.length - nNo;
  box.innerHTML =
    `<div class="slhd"><h3>Salidas y regresos</h3><div class="sldias" role="group" aria-label="Día">${dias
      .slice(0, 7)
      .map(d => `<button type="button" data-d="${d}"${d === salDia ? ' class="on"' : ""}>${esc(nomDia(d))}</button>`)
      .join("")}</div></div>` +
    (delDia.length
      ? `<p class="slres"><span class="no"><b>${nNo}</b> no regresaron</span><span class="si"><b>${nSi}</b> salieron y regresaron</span></p>` +
        grupos
          .map(
            ([t, g]) =>
              `<div class="slg"><div class="slt"><span class="sw" style="background:${colorTrans(t)}"></span><b>${esc(titulo(t))}</b></div><div class="slcs">${[
                ...g.no,
                ...g.si,
              ]
                .sort((a, b) => a.salio - b.salio)
                .map(chip)
                .join("")}</div></div>`
          )
          .join("")
      : `<p class="note">Ese día ninguna unidad se salió de la operación por más de 4 h.</p>`);
}

$("#salHist").addEventListener("click", e => {
  const d = e.target.closest("[data-d]");
  if (d) {
    salDia = d.dataset.d;
    renderSalidas();
    return;
  }
  const c = e.target.closest(".slc");
  if (c) fichaUnidad(c.dataset.k);
});
