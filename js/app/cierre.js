/* cierre.js · Descarga de buque TAGSA
   Reporte de cierre del buque: una hoja lista para imprimir o guardar en PDF (y botón de Excel),
   con cifras, tiempos, TM por transporte, por unidad y piloto, vueltas, bodegas y demoras.
   Usa las mismas reglas de toda la página: solo tus listados, TM exactas y hora de Guatemala.
   Se carga en el orden de index.html; todos comparten el mismo alcance global. */
// ---------- Reporte de cierre ----------
// En el reporte la fecha va completa (nunca "Hoy"), para que sirva cuando se lea después
const fechaCi = t => `${fmtDia.format(new Date(t)).slice(0, 5)} ${hm(t)}`;
function htmlCierre() {
  const E = datosEjecutivo(),
    { T, sal } = E,
    b = S.buque,
    U = unidades().lista.filter(u => u.salidas.length),
    prom = T.desp ? T.desc / T.desp : 0;
  const fila = cs => `<tr>${cs.map(c => `<td${c[1] ? ` class="${c[1]}"` : ""}>${c[0]}</td>`).join("")}</tr>`;
  const tablaH = (cab, filas, pie) =>
    `<table><thead><tr>${cab.map(h => `<th${h[1] ? ` class="${h[1]}"` : ""}>${esc(h[0])}</th>`).join("")}</tr></thead><tbody>${filas.join("")}</tbody>${pie ? `<tfoot>${pie}</tfoot>` : ""}</table>`;
  // Por transporte
  const porT = {};
  for (const v of sal) {
    const k = v.transporte || "Sin transporte",
      o = porT[k] || (porT[k] = { n: 0, tm: 0, u: new Set() });
    o.n++;
    o.tm += v.tm;
    o.u.add(norm(v.placa) || norm(v.piloto));
  }
  const trans = Object.entries(porT).sort((a, c) => c[1].tm - a[1].tm);
  // Por unidad (más TM primero)
  U.sort((a, c) => c.tm - a.tm);
  const dem = (S.demoras || []).slice().sort((a, c) => new Date(a.ini) - new Date(c.ini));
  const porMotivo = {};
  for (const d of dem)
    porMotivo[d.motivo] = (porMotivo[d.motivo] || 0) + Math.max(0, new Date(d.fin) - new Date(d.ini));
  const bods = bodegas().filter(x => !x.sinCarga && x.tot > 0);
  const kp = [
    ["Carga total", `${ntm.format(T.asig)} TM`],
    ["Descargado", `${ntm.format(T.desc)} TM`],
    ["Pendiente", `${ntm.format(T.rest)} TM`],
    ["Avance", `${nf1.format(T.pct * 100)}%`],
    ["Viajes", nf.format(T.desp)],
    ["Unidades que trabajaron", nf.format(U.length)],
    ["Promedio por viaje", `${ntm.format(prom)} TM`],
    ["Inicio de la operación", sal.length ? fechaCi(E.ini) : "—"],
    ["Primer viaje", sal.length ? fechaCi(E.primero) : "—"],
    ["Último camión", sal.length ? fechaCi(E.fin) : "—"],
    ["Duración (inicio de operación a último camión)", dur(E.ventana)],
    ["Tiempo no operado", E.parado ? dur(E.parado) : "Sin demoras"],
    ["TM por hora operada", E.tmh ? `${nf.format(E.tmh)} TM/h` : "—"],
  ];
  const generado = `${fmtDia.format(new Date())} ${hm(Date.now())}`;
  return `<div class="ci-hoja">
    <header class="ci-cab">
      <img src="img/logo-tagsa.png" alt="TAGSA">
      <div><small>Transporte a Granel, S. A. · Reporte de cierre de descarga</small>
        <h2>${esc(b.nombre || "Buque")}</h2>
        <p>${esc([b.viaje, b.muelle, S.productos.map(p => p.nombre).join(", ")].filter(Boolean).join(" · "))}</p></div>
      <div class="ci-gen"><small>Generado</small><b>${esc(generado)}</b><small>Hora de Guatemala</small></div>
    </header>
    <section class="ci-kp">${kp.map(([l, v]) => `<div><small>${esc(l)}</small><b>${esc(v)}</b></div>`).join("")}</section>
    <h3>Por transporte</h3>
    ${tablaH(
      [
        ["Transporte"],
        ["Unidades", "n"],
        ["Viajes", "n"],
        ["TM", "n"],
        ["% del total", "n"],
        ["Promedio por viaje", "n"],
      ],
      trans.map(([t, o]) =>
        fila([
          [esc(t)],
          [nf.format(o.u.size), "n"],
          [nf.format(o.n), "n"],
          [ntm.format(o.tm), "n"],
          [nf1.format(T.desc ? (o.tm / T.desc) * 100 : 0) + "%", "n"],
          [ntm.format(o.tm / o.n), "n"],
        ])
      ),
      fila([
        ["Total"],
        [nf.format(U.length), "n"],
        [nf.format(T.desp), "n"],
        [ntm.format(T.desc), "n"],
        ["100%", "n"],
        [ntm.format(prom), "n"],
      ])
    )}
    <h3>Por unidad y piloto</h3>
    ${tablaH(
      [
        ["Unidad"],
        ["Piloto"],
        ["Transporte"],
        ["Viajes", "n"],
        ["TM", "n"],
        ["TM por viaje", "n"],
        ["Vuelta prom.", "n"],
        ["Primera salida"],
        ["Última salida"],
      ],
      U.map(u =>
        fila([
          [esc(conNum(u.placa) || "—")],
          [esc(u.piloto || "—")],
          [esc(u.transporte || "—")],
          [nf.format(u.salidas.length), "n"],
          [ntm.format(u.tm), "n"],
          [ntm.format(u.tm / u.salidas.length), "n"],
          [u.vuelta ? esc(dur(u.vuelta)) : "—", "n"],
          [esc(fechaCi(u.salidas[0]))],
          [esc(fechaCi(u.last))],
        ])
      ),
      fila([
        ["Total"],
        [""],
        [""],
        [nf.format(T.desp), "n"],
        [ntm.format(T.desc), "n"],
        [ntm.format(prom), "n"],
        [""],
        [""],
        [""],
      ])
    )}
    <div class="ci-dos">
      <div><h3>Por bodega</h3>${
        bods.length
          ? tablaH(
              [["Bodega"], ["Descargado", "n"], ["Total", "n"], ["Avance", "n"]],
              bods.map(x =>
                fila([
                  [`B${x.b}`],
                  [ntm.format(x.desc), "n"],
                  [ntm.format(x.tot), "n"],
                  [nf1.format(x.tot ? (x.desc / x.tot) * 100 : 0) + "%", "n"],
                ])
              )
            )
          : "<p>Sin bodegas con producto.</p>"
      }</div>
      <div><h3>Demoras por motivo</h3>${
        dem.length
          ? tablaH(
              [["Motivo"], ["Tiempo", "n"]],
              Object.entries(porMotivo).map(([m, ms]) => fila([[esc(m)], [esc(dur(ms)), "n"]])),
              fila([["Total (sin contar doble)"], [esc(dur(E.parado)), "n"]])
            )
          : "<p>Sin demoras registradas.</p>"
      }</div>
    </div>
    ${
      dem.length
        ? `<h3>Registro de demoras</h3>${tablaH(
            [["Motivo"], ["Inicio"], ["Fin"], ["Duración", "n"], ["Observación"]],
            dem.map(d =>
              fila([
                [esc(d.motivo)],
                [esc(fechaCi(new Date(d.ini).getTime()))],
                [esc(fechaCi(new Date(d.fin).getTime()))],
                [esc(dur(Math.max(0, new Date(d.fin) - new Date(d.ini)))), "n"],
                [esc(d.obs || "—")],
              ])
            )
          )}`
        : ""
    }
    <p class="ci-nota">Solo cuentan los viajes de las placas de tus listados con su mismo transporte. TM exactas del arrastre. Duración = desde el inicio de la operación hasta que salió el último camión. Horas operadas = esa duración menos las demoras registradas.</p>
    <div class="ci-firmas"><div>Elaborado por</div><div>Revisado por</div><div>Recibido por</div></div>
  </div>`;
}
function abrirCierre() {
  const box = $("#cierre");
  $("#cierreHoja").innerHTML = htmlCierre();
  box.hidden = false;
  document.body.classList.add("ci-on");
  box.scrollTop = 0;
}
function cerrarCierre() {
  $("#cierre").hidden = true;
  document.body.classList.remove("ci-on");
}
document.addEventListener("click", e => {
  if (e.target.closest("[data-cierre]")) abrirCierre();
  else if (e.target.closest("#ciCerrar")) cerrarCierre();
  else if (e.target.closest("#ciImp")) window.print();
  else if (e.target.closest("#ciExcel")) $("#ex").click();
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && !$("#cierre").hidden) cerrarCierre();
});
