/* pantalla.js · Descarga de buque TAGSA
   Pintar pantalla: encabezado, cifras clave, barco y reloj.
   Se carga en el orden de index.html; todos comparten el mismo alcance global. */
// ---------- Pintar pantalla ----------
function render(todo = true) {
  renderBuques();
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
  // El % siempre termina en el valor de los datos más nuevos (antes se quedaba con el de la primera carga)
  window.__pctFin = T.pct * 100;
  if (!window.__pctAnim) $("#pct").innerHTML = `${esc(nf1.format(T.pct * 100))}<small>%</small>`;
  // Al abrir la página el % sube de 0 al valor real (una sola vez, menos de 1 s)
  if (!window.__pctAnim && T.pct > 0 && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    window.__pctAnim = 1;
    const t0 = performance.now(),
      paso = now => {
        const f = Math.min(1, (now - t0) / 900),
          fin = window.__pctFin,
          v = fin * (1 - Math.pow(1 - f, 3));
        $("#pct").innerHTML = `${esc(nf1.format(f < 1 ? v : fin))}<small>%</small>`;
        if (f < 1) requestAnimationFrame(paso);
        else window.__pctAnim = 2;
      };
    requestAnimationFrame(paso);
    // por si el cel congela la animación (pestaña en segundo plano), se corrige igual
    setTimeout(() => {
      window.__pctAnim = 2;
      $("#pct").innerHTML = `${esc(nf1.format(window.__pctFin))}<small>%</small>`;
    }, 1600);
  } else if (window.__pctAnim === 2 || T.pct <= 0)
    $("#pct").innerHTML = `${esc(nf1.format(T.pct * 100))}<small>%</small>`;
  const listo = !!T.asig && T.rest <= 0;
  $(".stats").classList.toggle("listo", listo);
  $("#pchip").innerHTML = listo
    ? `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>Descarga completa`
    : T.asig
      ? `Faltan <b>${esc(ntm.format(T.rest))} TM</b>`
      : "";
  $("#pchip").hidden = !T.asig;
  $("#pg").style.width = T.pct * 100 + "%";
  $(".stats").style.setProperty("--p", Math.min(1, Math.max(0, T.pct || 0)));
  $("#pgt").innerHTML =
    `<b>${esc(ntm.format(T.desc))} de ${esc(ntm.format(T.asig))} TM descargadas</b>` +
    `<span>` +
    [
      (() => {
        // Ya terminado: la descarga duró desde el inicio de la operación hasta que salió el último camión
        const i0 = T.asig && T.rest <= 0 && T.ultima ? inicioOp() : null;
        if (i0 && T.ultima > i0) return `${esc(dur(T.ultima - i0))} de descarga (desde ${esc(diaHora(i0))})`;
        return T.horas > 0 ? `${esc(nf1.format(T.horas))} h de operación` : "";
      })(),
      T.oficial ? `según el reporte del puerto${T.oficial.fecha ? " de " + esc(T.oficial.fecha) : ""}` : "",
      T.ultima ? `último viaje ${esc(diaHora(T.ultima))}` : "",
      filtrando() && T.mioN != null ? `${nf.format(T.mioN)} viajes de tus transportes` : "",
    ]
      .filter(Boolean)
      .map(x => `<em> · </em>${x}`)
      .join("") +
    `</span>`;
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
  // Mini gráficas de tendencia (una por hora, del primer al último viaje de tus listados)
  const serie = (() => {
    const v = todos()
      .slice()
      .sort((a, b) => a.hora - b.hora);
    if (v.length < 2) return null;
    const h0 = Math.floor(v[0].hora / 3600e3),
      n = Math.min(72, Math.floor(v[v.length - 1].hora / 3600e3) - h0 + 1);
    if (n < 2) return null;
    const tm = Array(n).fill(0),
      vj = Array(n).fill(0);
    for (const x of v) {
      const k = Math.min(n - 1, Math.floor(x.hora / 3600e3) - h0);
      tm[k] += x.tm;
      vj[k]++;
    }
    let ac = 0;
    const queda = tm.map(t => Math.max(0, T.asig - (ac += t)));
    return { tm, vj, queda, prom: tm.map((t, i) => (vj[i] ? t / vj[i] : null)) };
  })();
  const spark = (ys, color) => {
    if (!ys) return "";
    const pts = ys.map((y, i) => [i, y]).filter(p => p[1] != null);
    if (pts.length < 2) return "";
    const mx = Math.max(...pts.map(p => p[1])),
      mn = Math.min(...pts.map(p => p[1])),
      X = i => (i / (ys.length - 1)) * 100,
      Y = y => 28 - ((y - mn) / (mx - mn || 1)) * 24;
    const d = pts.map((p, i) => `${i ? "L" : "M"}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join("");
    return `<svg class="spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true" style="--c:${color}"><path d="${d}L${X(pts[pts.length - 1][0]).toFixed(1)},30L${X(pts[0][0]).toFixed(1)},30Z" class="sa"/><path d="${d}" class="sl" vector-effect="non-scaling-stroke"/></svg>`;
  };
  const sk = serie
    ? [
        spark(serie.queda, "#f5b15e"),
        spark(serie.vj, "#5b9bff"),
        "",
        spark(serie.tm, "#34d399"),
        spark(serie.prom, "#a78bfa"),
        "",
      ]
    : [];
  // Ya terminó: nada sigue "en circuito" y el ritmo es el de toda la descarga (inicio de la operación a último camión)
  const acabo = !!T.asig && T.rest <= 0 && !!T.ultima,
    i0 = acabo ? inicioOp() : null,
    durOp = i0 && T.ultima > i0 ? (T.ultima - i0) / 3600e3 : 0,
    trs = [
      ...new Set(
        salidos()
          .map(v => String(v.transporte || "").trim())
          .filter(Boolean)
      ),
    ];
  $("#kpis").innerHTML = [
    T.merma
      ? [ntm.format(T.merma) + " TM", `Merma (${nf1.format((T.merma / T.asig) * 100)}%)`]
      : [ntm.format(T.rest) + " TM", "Quedan en el buque"],
    [nf.format(T.desp), "Despachadas"],
    acabo ? [nf.format(T.circ), "Unidades activas"] : [nf.format(T.circ), "Unidades en circuito"],
    acabo && durOp > 0.25
      ? [nf.format(T.desc / durOp) + " TM/h", "Ritmo total"]
      : [
          T.ritmo1H != null ? nf.format(T.ritmo1) + " TM/h" : T.ritmo ? nf.format(T.ritmo) + " TM/h" : "—",
          T.ritmo1H != null ? `Ritmo ${hm24(T.ritmo1H - 3600e3)} a ${hm24(T.ritmo1H)}` : "Ritmo promedio",
        ],
    [T.desp ? nf2.format(T.desc / T.desp) + " TM" : "—", "Promedio / viaje"],
    acabo
      ? [
          hm(T.ultima),
          `Último camión${diaHora(T.ultima).split(" ")[0] === "Hoy" ? "" : " · " + diaHora(T.ultima).split(" ")[0]}`,
        ]
      : [eta, "Fin estimado"],
  ]
    .map((k, i) => `<div class="kpi"><b>${esc(k[0])}</b><span>${esc(k[1])}</span>${sk[i] || ""}</div>`)
    .join("");

  {
    const U0 = unidades(),
      enc = U0.lista.filter(u => u.est === "c" || u.est === "d").length,
      bu = $("#bd-unidades");
    bu.hidden = !enc || (!!T.asig && T.rest <= 0);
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
  // Ya terminado: la barra fija dice cuántas trabajaron y a qué hora terminó
  {
    const fin = !!T.asig && T.rest <= 0 && !!T.ultima;
    $("#fCirc").nextElementSibling.textContent = fin ? "trabajaron" : "en circuito";
    if (fin) $("#fEta").textContent = hm(T.ultima);
    $("#fEta").nextElementSibling.textContent = fin ? "terminó" : "fin estimado";
  }
  if (!render.yaAnimo) {
    render.yaAnimo = true;
    animarCifras([...document.querySelectorAll("#kpis .kpi b, #regiones b")]);
  }
  renderArrastre(T);
  renderUnidades();
  renderGerente(T);
  renderRanking();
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
  // Saludo según la hora de Guatemala (se ve en el tema Cristal)
  const h = +d.toLocaleString("en-US", { timeZone: ZONA, hour: "numeric", hourCycle: "h23" }) % 24,
    sal = $("#saludo");
  if (sal)
    sal.textContent =
      (h < 12 ? "Buenos días" : h < 19 ? "Buenas tardes" : "Buenas noches") +
      ", equipo TAGSA · " +
      f.charAt(0).toUpperCase() +
      f.slice(1);
}
setInterval(reloj, 15000);
setTimeout(reloj, 0);
