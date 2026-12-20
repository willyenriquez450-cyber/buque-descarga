/* =========================================================
   turnos.js
   1. Turno día (06:00–18:00) contra turno noche (18:00–06:00), por transporte
   2. Botón para mandar el avance por WhatsApp
   Solo cuentan los viajes de tus listados (placa y transporte), en hora de Guatemala.
   ========================================================= */

const plural = (n, uno, varios) => `${nf.format(n)} ${n === 1 ? uno : varios}`;
// Fecha completa para mensajes que se leen después (no "Hoy")
const fechaWa = t => `${diaCorto(gt(t).dia)} ${hm(t)}`;
// ---------- 1. Turno día vs noche ----------
// El turno noche que empieza a las 18:00 de un día termina a las 06:00 del siguiente:
// los viajes de 00:00 a 05:59 son del turno noche del día anterior.
const turnoDe = t => {
  const { dia, h } = gt(t);
  if (h >= 6 && h < 18) return { k: dia + "-d", dia, tipo: "d" };
  const base = h < 6 ? gt(t - 24 * HORA).dia : dia;
  return { k: base + "-n", dia: base, tipo: "n" };
};
const nomTurno = x => {
  const sig = gt(Date.parse(x.dia + "T12:00:00Z") + 24 * HORA).dia;
  return x.tipo === "d"
    ? { t: "Turno día", s: `${diaCorto(x.dia)} · 06:00 a 18:00` }
    : { t: "Turno noche", s: `${diaCorto(x.dia)} → ${diaCorto(sig)} · 18:00 a 06:00` };
};
const ICO_TURNO = {
  d: `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.5" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  n: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" fill="currentColor"/></svg>`,
};

function renderTurnos(salTodo) {
  const box = $("#exTurnos");
  if (!box) return;
  pintarFiltroDia("#exTurnosF", salTodo, v => turnoDe(v.hora).dia);
  const sal = filtrarDia(salTodo, v => turnoDe(v.hora).dia);
  if (!sal.length) {
    box.innerHTML = `<p class="exnota">Todavía no hay viajes para comparar los turnos.</p>`;
    return;
  }
  const turnos = {},
    tipos = { d: { tm: 0, n: 0, u: new Set() }, n: { tm: 0, n: 0, u: new Set() } };
  for (const v of sal) {
    const x = turnoDe(v.hora),
      k = norm(v.placa) || norm(v.piloto),
      t = String(v.transporte || "—").trim();
    const o = turnos[x.k] || (turnos[x.k] = { ...x, tm: 0, n: 0, u: new Set(), por: {} });
    o.tm += v.tm;
    o.n++;
    o.u.add(k);
    const p = o.por[t] || (o.por[t] = { t, tm: 0, n: 0, u: new Set() });
    p.tm += v.tm;
    p.n++;
    p.u.add(k);
    tipos[x.tipo].tm += v.tm;
    tipos[x.tipo].n++;
    tipos[x.tipo].u.add(k);
  }
  const lista = Object.values(turnos).sort((a, b) => (a.k < b.k ? -1 : 1));
  const mx = Math.max(...lista.flatMap(o => Object.values(o.por).map(p => p.tm)), 1);
  const tot = tipos.d.tm + tipos.n.tm || 1;
  const tile = (tp, nombre) =>
    `<div class="exk tnk ${tp}"><span>${ICO_TURNO[tp]}${nombre}</span><b>${esc(ntm.format(tipos[tp].tm))} TM</b><small>${plural(tipos[tp].n, "viaje", "viajes")} · ${plural(tipos[tp].u.size, "unidad activa", "unidades activas")} · ${esc(nf1.format((tipos[tp].tm / tot) * 100))}% del total</small></div>`;
  box.innerHTML =
    `<div class="tnres">${tile("d", "Turno día · 06 a 18 h")}${tile("n", "Turno noche · 18 a 06 h")}</div>` +
    lista
      .map(o => {
        const nt = nomTurno(o);
        return (
          `<div class="tnb ${o.tipo}"><div class="tnh"><span class="tni">${ICO_TURNO[o.tipo]}</span><div><b>${nt.t}</b><small>${esc(nt.s)}</small></div><em>${esc(ntm.format(o.tm))} TM<small>${plural(o.u.size, "unidad activa", "unidades activas")} · ${plural(o.n, "viaje", "viajes")}</small></em></div>` +
          Object.values(o.por)
            .sort((a, b) => b.tm - a.tm)
            .map(
              p =>
                `<div class="tnr"><span class="tnt"><span class="sw" style="background:${colorTrans(p.t)}"></span>${esc(p.t)}</span><span class="tnu"><b>${p.u.size}</b> ${p.u.size === 1 ? "unidad activa" : "unidades activas"} · ${plural(p.n, "viaje", "viajes")}</span><span class="tnbar"><i style="--w:${(p.tm / mx) * 100}%"></i></span><b class="tntm">${esc(ntm.format(p.tm))} TM</b></div>`
            )
            .join("") +
          `</div>`
        );
      })
      .join("");
}

// ---------- 2. Avance por WhatsApp ----------
function textoWhatsApp() {
  const T = totales(),
    b = S.buque || {},
    sal = salidos(),
    acabo = !!T.asig && T.rest <= 0 && !!T.ultima;
  const L = [];
  L.push(
    `🚢 *${b.nombre || "Buque"}*` +
      ([b.viaje, b.muelle].filter(Boolean).length ? ` · ${[b.viaje, b.muelle].filter(Boolean).join(" · ")}` : "")
  );
  if (T.asig) {
    L.push(`📊 Avance: *${nf1.format(T.pct * 100)}%* (${ntm.format(T.desc)} de ${ntm.format(T.asig)} TM)`);
    L.push(`⏳ Quedan: *${ntm.format(T.rest)} TM*`);
  } else L.push(`📊 Descargado: *${ntm.format(T.desc)} TM*`);
  if (acabo) {
    const i0 = inicioOp(),
      d = i0 && T.ultima > i0 ? T.ultima - i0 : 0;
    L.push(`✅ *Descarga terminada* · último camión ${fechaWa(T.ultima)}`);
    if (d) L.push(`🕒 Duración: ${dur(d)} (desde ${fechaWa(i0)}) · Ritmo ${nf.format(T.desc / (d / HORA))} TM/h`);
  } else {
    if (T.ritmo)
      L.push(
        `⚙️ Ritmo: ${nf.format(T.ritmo)} TM/h${T.ritmo1H != null ? ` (${pad(gt(T.ritmo1H - HORA).h)}:00 a ${pad(gt(T.ritmo1H).h)}:00)` : T.ritmo3 ? " (últimas 3 h)" : ""}`
      );
    if (T.eta) L.push(`🏁 Fin estimado: ${fechaWa(T.eta.getTime())}`);
    if (b.meta) L.push(`🎯 Hora meta: ${fechaWa(new Date(b.meta).getTime())}`);
    if (conArrastre()) {
      const UU = unidades(),
        enC = UU.lista.filter(u => u.est !== "f").length,
        lentas = UU.lista.filter(
          u => !u.abierta && u.last && UU.ref - u.last >= 2 * HORA && UU.ref - u.last <= 4 * HORA
        ).length,
        fuera = UU.lista.filter(u => u.parada).length;
      L.push(`🚚 En circuito: *${nf.format(enC)}* ${enC === 1 ? "unidad" : "unidades"}`);
      if (lentas) L.push(`⚠️ ${plural(lentas, "unidad lleva", "unidades llevan")} más de 2 h sin aparecer`);
      if (fuera) L.push(`🔴 ${plural(fuera, "unidad fuera", "unidades fuera")} de la operación (más de 4 h)`);
    }
  }
  // Por transporte: TM, viajes y unidades (activas ahora, o las que trabajaron si ya terminó)
  const U = conArrastre() ? unidades().lista : [];
  const porT = {};
  for (const v of sal) {
    const t = String(v.transporte || "—").trim(),
      o = porT[t] || (porT[t] = { t, tm: 0, n: 0, u: new Set() });
    o.tm += v.tm;
    o.n++;
    o.u.add(norm(v.placa) || norm(v.piloto));
  }
  const ts = Object.values(porT).sort((a, c) => c.tm - a.tm);
  if (ts.length) {
    L.push("", "*Por transporte*");
    for (const o of ts) {
      const act = U.filter(u => String(u.transporte || "").trim() === o.t && u.est !== "f").length;
      const unid = acabo
        ? `${o.u.size} unidades trabajaron`
        : `${act} ${act === 1 ? "unidad activa" : "unidades activas"}`;
      L.push(`• ${o.t}: ${ntm.format(o.tm)} TM · ${plural(o.n, "viaje", "viajes")} · ${unid}`);
    }
  }
  if (S.arrastre && S.arrastre.actualizado)
    L.push("", `🕘 Arrastre: ${fechaWa(S.arrastre.actualizado)} (hora de Guatemala)`);
  L.push("TAGSA · Transporte a Granel");
  return L.join("\n");
}
$("#waBtn").onclick = () => {
  const txt = textoWhatsApp();
  try {
    navigator.clipboard && navigator.clipboard.writeText(txt).catch(() => {});
  } catch (e) {}
  window.open("https://wa.me/?text=" + encodeURIComponent(txt), "_blank", "noopener");
};
