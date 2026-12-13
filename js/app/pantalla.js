/* pantalla.js · Descarga de buque TAGSA
   Pintar pantalla: encabezado, cifras clave, barco y reloj.
   Se carga en el orden de index.html; todos comparten el mismo alcance global. */
// ---------- Pintar pantalla ----------
function render(todo = true) {
  const T = totales(),
    b = S.buque;
  $("#ttl").textContent = b.nombre || "Descarga de buque";
  renderRegiones(T);
  renderHistorial();
  document.title = (b.nombre ? b.nombre + " · " : "") + "Descarga de buque · TAGSA";
  const prods = S.productos
    .filter(p => S.proveedores.some(x => x.prod === p.id) || todos().some(v => norm(v.producto) === norm(p.nombre)))
    .map(p => p.nombre)
    .join(", ");
  $("#sub").textContent = [b.viaje, b.muelle, prods].filter(Boolean).join(" · ");
  const activa = !!T.asig && T.rest > 0 && !!(T.circ || salidos().some(v => v.hora >= Date.now() - 3600e3));
  $("#estado").textContent = !T.asig
    ? "Pon la carga total del buque"
    : T.rest <= 0
      ? "Descarga terminada"
      : activa
        ? "Descarga activa"
        : "Descarga en pausa";
  $("#estado").parentElement.classList.toggle("ok", activa || (!!T.asig && T.rest <= 0));
  $("#pct").innerHTML = `${esc(nf1.format(T.pct * 100))}<small>%</small>`;
  $("#pg").style.width = T.pct * 100 + "%";
  $("#pgt").textContent =
    `${ntm.format(T.desc)} de ${ntm.format(T.asig)} TM descargadas` +
    (T.horas > 0 ? ` · ${nf1.format(T.horas)} h de operación` : "") +
    (T.ultima ? ` · último viaje ${diaHora(T.ultima)}` : "") +
    (filtrando() && T.mioN != null ? ` · ${nf.format(T.mioN)} viajes de tus transportes` : "");
  $("#smp").hidden = !S.muestra;
  const eta = T.eta
    ? T.eta.toLocaleString("es-GT", {
        timeZone: ZONA,
        weekday: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }) + ampm(T.eta)
    : "—";
  $("#kpis").innerHTML = [
    [ntm.format(T.rest) + " TM", "Quedan en el buque"],
    [nf.format(T.desp), "Unidades despachadas"],
    [nf.format(T.circ), "Unidades en circuito"],
    [T.ritmo ? nf.format(T.ritmo) + " TM/h" : "—", T.ritmo3 ? "Ritmo últimas 3 h" : "Ritmo promedio"],
    [T.desp ? nf2.format(T.desc / T.desp) + " TM" : "—", "Promedio por viaje"],
    T.asig && T.rest <= 0 && T.ultima ? [diaHora(T.ultima), "Terminó (último viaje)"] : [eta, "Fin estimado"],
  ]
    .map(k => `<div class="kpi"><b>${esc(k[0])}</b><span>${esc(k[1])}</span></div>`)
    .join("");

  {
    const U0 = unidades(),
      enc = U0.lista.filter(u => u.est === "c" || u.est === "d").length,
      bu = $("#bd-unidades");
    bu.hidden = !enc;
    bu.textContent = enc;
    const nh = (S.historial || []).length,
      ba = $("#bd-avance");
    ba.hidden = !nh;
    ba.textContent = nh;
  }
  $("#fNom").textContent = b.nombre || "Descarga de buque";
  $("#fSub").textContent = $("#estado").textContent;
  $("#fPct").textContent = nf1.format(T.pct * 100) + "%";
  $("#fPg").style.width = T.pct * 100 + "%";
  $("#fRest").textContent = ntm.format(T.rest) + " TM";
  $("#fCirc").textContent = nf.format(T.circ);
  $("#fEta").textContent = eta;
  if (!render.yaAnimo) {
    render.yaAnimo = true;
    animarCifras([$("#pct"), ...document.querySelectorAll("#kpis .kpi b, #regiones b")]);
  }
  renderArrastre(T);
  renderUnidades();
  renderGerente(T);
  renderEjecutivo();

  // Por producto: lo descargado (y contra lo asignado si lo hay)
  const porProd = S.productos
    .map(p => {
      const f = S.proveedores.filter(x => x.prod === p.id),
        a = f.reduce((s, x) => s + num(x.asignado), 0);
      const d = conArrastre()
        ? todos()
            .filter(v => esDelProducto(v, p))
            .reduce((s, v) => s + v.tm, 0)
        : f.reduce((s, x) => s + num(x.descargado), 0);
      return { p, a, d };
    })
    .filter(x => x.a || x.d);
  const maxD = Math.max(1, ...porProd.map(x => x.d));
  $("#byp").innerHTML = porProd.length
    ? porProd
        .map(x => {
          const w = x.a ? Math.min(100, (x.d / x.a) * 100) : (x.d / maxD) * 100;
          return `<div class="row"><div><span class="sw" style="background:${esc(x.p.color)}"></span>${esc(x.p.nombre)}</div><div class="bar"><i style="width:${w}%;background:${esc(x.p.color)}"></i></div><small>${x.a ? `${ntm.format(x.d)} / ${ntm.format(x.a)} TM · ${nf.format(w)}%` : `${ntm.format(x.d)} TM descargadas`}</small></div>`;
        })
        .join("")
    : `<div class="empty">Aún no hay producto descargado.</div>`;
  $("#byb").innerHTML = T.asig
    ? bodegas()
        .filter(h => !h.sinCarga)
        .map(h => {
          const pc = h.tot ? (h.desc / h.tot) * 100 : 0;
          return `<div class="row"><div>Bodega ${h.b}</div><div class="bar"><i style="width:${pc}%;background:var(--blue)"></i></div><small>${ntm.format(h.desc)} / ${ntm.format(h.tot)} TM · ${nf.format(pc)}%</small></div>`;
        })
        .join("") +
      (num(b.total) &&
      !(b.capBodegas || []).some(v => num(v)) &&
      !S.proveedores.some(p => num(p.asignado)) &&
      (S.buque.bodSel || []).length !== 1
        ? `<p class="note">Bodegas repartidas parejo del total. Puedes poner la cantidad de cada una en “Buque y operación”.</p>`
        : "")
    : `<div class="empty">Pon la carga total del buque en “Buque y operación”.</div>`;

  const enC = S.proveedores.filter(p => num(p.circuito) > 0);
  $("#circ").innerHTML = enC.length
    ? enC
        .map(
          p =>
            `<div class="row"><div>${esc(p.nombre)}<br><small>${esc(prod(p.prod).nombre)}</small></div><div class="trk" style="color:${esc(prod(p.prod).color)}">${'<svg aria-hidden="true"><use href="#truck"/></svg>'.repeat(Math.min(num(p.circuito), 20))}${num(p.circuito) > 20 ? "<small>+más</small>" : ""}</div><span class="cnt">${nf.format(num(p.circuito))}</span></div>`
        )
        .join("")
    : `<div class="empty">No hay camiones en el circuito.</div>`;

  if (todo) {
    renderTabla();
    renderForm();
    renderSlots();
  } else actualizarSlots();
  dibujar();
}

// Cifras que suben de 0 a su valor al abrir la página
function animarCifras(els) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (const el of els) {
    const n = el.firstChild;
    if (!n || n.nodeType !== 3) continue;
    const txt = n.nodeValue,
      m = txt.match(/^(\d[\d,]*)(\.\d+)?(.*)$/);
    if (!m) continue;
    const fin = parseFloat((m[1] + (m[2] || "")).replace(/,/g, "")),
      dec = m[2] ? m[2].length - 1 : 0,
      resto = m[3];
    const fmt = new Intl.NumberFormat("es-GT", { minimumFractionDigits: dec, maximumFractionDigits: dec });
    const t0 = performance.now(),
      dur = 1300;
    const paso = t => {
      const k = Math.min(1, (t - t0) / dur),
        e = 1 - Math.pow(1 - k, 3);
      if (el.firstChild !== n) return;
      n.nodeValue = fmt.format(fin * e) + resto;
      if (k < 1) requestAnimationFrame(paso);
      else n.nodeValue = txt;
    };
    requestAnimationFrame(paso);
  }
}
// Reloj en vivo en el encabezado
function reloj() {
  const el = $("#reloj");
  if (!el) return;
  const d = new Date();
  el.querySelector("b").textContent =
    d.toLocaleTimeString("es-GT", {
      timeZone: ZONA,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }) + ampm(d);
  const f = d.toLocaleDateString("es-GT", { timeZone: ZONA, weekday: "long", day: "numeric", month: "long" });
  el.querySelector("span").textContent = f.charAt(0).toUpperCase() + f.slice(1);
}
setInterval(reloj, 15000);
setTimeout(reloj, 0);
