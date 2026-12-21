/* paneles.js · Descarga de buque TAGSA
   Paneles: alertas, semáforo, meta de fin, unidades (Ver detalle) y configuración.
   Se carga en el orden de index.html; todos comparten el mismo alcance global. */
// ---------- Panel del gerente ----------
function renderGerente(T) {
  const U = unidades(),
    L = U.lista,
    sal = salidos(),
    al = [];
  const ahora = U.ref;
  // Ritmo: últimas 2 h contra las 2 h anteriores
  const tmEn = (a, b) => sal.filter(v => v.hora > a && v.hora <= b).reduce((s, v) => s + v.tm, 0);
  const r1 = tmEn(ahora - 2 * 3600e3, ahora) / 2,
    r0 = tmEn(ahora - 4 * 3600e3, ahora - 2 * 3600e3) / 2;
  // Semáforo por transporte
  const porT = {};
  for (const u of L) {
    const k = u.transporte || "Sin transporte";
    const o = porT[k] || (porT[k] = { lst: 0, act: 0, trab: 0, par: [], vueltas: [], tm3: 0, tm6: 0 });
    o.lst++;
    if (u.est !== "f") o.act++;
    if (u.salidas.length) o.trab++;
    if (u.vuelta) o.vueltas.push(u.vuelta);
    if (u.parada) o.par.push(u);
    if (u.abierta) (o.abi || (o.abi = [])).push(u);
  }
  for (const v of sal)
    if (v.hora > ahora - 6 * 3600e3) {
      const o = porT[v.transporte];
      if (o) o[v.hora > ahora - 3 * 3600e3 ? "tm3" : "tm6"] += v.tm;
    }
  const filas = Object.entries(porT)
    .filter(([, o]) => o.trab || hayListados())
    .sort((a, b) => b[1].tm3 - a[1].tm3);
  $("#sema").innerHTML = filas.length
    ? filas
        .map(([t, o]) => {
          const base = hayListados() ? o.lst : Math.max(o.trab, 1),
            util = base ? o.act / base : 0;
          const k = util >= 0.7 && !o.par.length ? "v" : util >= 0.4 ? "a" : "r";
          const vp = o.vueltas.length ? o.vueltas.reduce((a, d) => a + d, 0) / o.vueltas.length : 0;
          // Ritmo de las últimas 3 h contra las 3 h anteriores
          const tend =
            o.tm6 > 0 && Math.abs(o.tm3 / o.tm6 - 1) >= 0.05
              ? `<em class="semt ${o.tm3 >= o.tm6 ? "ok" : "mal"}" title="Contra las 3 h anteriores">${o.tm3 >= o.tm6 ? "▲" : "▼"} ${nf.format(Math.abs(o.tm3 / o.tm6 - 1) * 100)}%</em>`
              : o.tm6 > 0
                ? `<em class="semt" title="Contra las 3 h anteriores">= igual</em>`
                : "";
          return `<button type="button" class="sem ${k}" data-t="${esc(t)}" title="Ver las unidades de ${esc(t)}"><span class="dot"></span><div>${esc(t)}<small>${o.act} de ${base} activas · vuelta ${vp ? esc(dur(vp)) : "—"}${o.par.length ? ` · <b style="color:#d63c3c">${o.par.length} fuera</b>` : ""}</small></div><div class="num">${esc(nf.format(o.tm3 / 3))}<small> TM/h</small>${tend}</div><div class="mbar"><i style="width:${Math.min(100, util * 100)}%"></i></div><span class="semv">Ver unidades ›</span></button>`;
        })
        .join("")
    : `<div class="empty">Sube listados y arrastre para ver cómo va cada transporte.</div>`;
  // Alertas
  // Solo las alertas nuevas: unidades que se salieron después del arrastre anterior
  const previo = (S.arrastre && S.arrastre.previo) || 0;
  for (const [t, o0] of filas) {
    const o = { ...o0, par: o0.par.filter(u => u.last + 4 * 3600e3 > previo) };
    if (o.par.length)
      al.push([
        "r",
        `${t} sacó ${o.par.length} ${o.par.length === 1 ? "unidad" : "unidades"} de la operación`,
        "Más de 4 h sin aparecer en el arrastre",
        o.par
          .sort((a, b) => a.last - b.last)
          .map(u => {
            const h = (ahora - u.last) / 3600e3;
            return {
              n: numUnidad(u.placa),
              placa: u.placa || u.piloto,
              t: dur(ahora - u.last),
              sub: `${u.salidas.length} ${u.salidas.length === 1 ? "viaje" : "viajes"} · última carga ${hm(u.last)}`,
              key: norm(u.placa) || norm(u.piloto),
              k: h >= 10 ? "x" : h >= 6 ? "r" : "a",
            };
          }),
      ]);
  }
  for (const [t, o] of filas)
    if (o.abi && o.abi.length) {
      const L = o.abi.sort((a, b) => a.entrada - b.entrada),
        viejo = ahora - L[0].entrada;
      al.push([
        viejo > 2 * 3600e3 ? "r" : "a",
        `${t}: ${L.length} ${L.length === 1 ? "unidad no ha" : "unidades no han"} cerrado peso`,
        `Entraron a la operación y todavía no salen: ` +
          L.slice(0, 6)
            .map(u => `${u.placa || u.piloto} (entró ${hm(u.entrada)}, hace ${dur(ahora - u.entrada)})`)
            .join(", ") +
          (L.length > 6 ? "…" : ""),
      ]);
    }
  if (r0 > 0 && r1 < r0 * 0.8)
    al.push([
      "r",
      `El ritmo bajó ${nf.format((1 - r1 / r0) * 100)}% en las últimas 2 h`,
      `${nf.format(r1)} TM/h ahora contra ${nf.format(r0)} TM/h antes.`,
    ]);
  else if (r0 > 0 && r1 > r0 * 1.15)
    al.push([
      "v",
      `El ritmo subió ${nf.format((r1 / r0 - 1) * 100)}% en las últimas 2 h`,
      `${nf.format(r1)} TM/h ahora contra ${nf.format(r0)} TM/h antes.`,
    ]);
  const meta = S.buque.meta ? new Date(S.buque.meta).getTime() : null;
  if (meta && T.rest > 0) {
    if (!T.eta) al.push(["a", "Sin ritmo suficiente para calcular el fin", "Pega el arrastre actualizado."]);
    else if (T.eta.getTime() > meta)
      al.push([
        "r",
        `Vamos tarde: con este ritmo terminamos ${dur(T.eta.getTime() - meta)} después de la meta`,
        `Fin estimado ${diaHora(T.eta.getTime())} · meta ${diaHora(meta)}.`,
      ]);
    else
      al.push([
        "v",
        `Vamos a tiempo: terminamos ${dur(meta - T.eta.getTime())} antes de la meta`,
        `Fin estimado ${diaHora(T.eta.getTime())}.`,
      ]);
  }
  for (const h of bodegas()) {
    const pc = h.tot ? h.desc / h.tot : 0;
    if (pc >= 0.9 && h.rest > 0)
      al.push([
        "a",
        `Bodega ${h.b} al ${nf.format(pc * 100)}%: quedan ${ntm.format(h.rest)} TM`,
        "Prepara el cambio de grúa o de bodega.",
      ]);
  }
  for (const [t, o] of filas) {
    const sin = o.lst - o.trab;
    if (hayListados() && o.lst && sin / o.lst >= 0.3)
      al.push([
        "i",
        `${t}: ${sin} unidades del listado no han hecho ningún viaje`,
        "Revisa si están disponibles o si faltan en el arrastre.",
      ]);
  }
  if (filtrando() && todoArrastre().length && !sal.length)
    al.push([
      "r",
      "Ninguna placa del arrastre coincide con tus listados de pilotos",
      "Revisa que las placas del listado estén escritas igual que en el arrastre (ej. C-786BGK), o desmarca “Solo mis pilotos”.",
    ]);
  {
    const tb = num(S.buque.total),
      ta = S.arrastre && S.arrastre.totalBuque;
    if (tb > 0 && ta > 0 && Math.abs(tb - ta) > Math.max(5, ta * 0.005))
      al.push([
        "i",
        `El total del buque (${ntm.format(tb)} TM) no cuadra con el arrastre (${ntm.format(ta)} TM)`,
        "El arrastre dice Saldo + Pendiente = " +
          ntm.format(ta) +
          " TM. Borra el total en Buque y operación para usar el del arrastre.",
      ]);
  }
  if (conArrastre() && Date.now() - S.arrastre.actualizado > 2 * 3600e3)
    al.push([
      "a",
      "El arrastre no se actualiza desde " + diaHora(S.arrastre.actualizado),
      "Pega el arrastre más reciente para que las cifras estén al día.",
    ]);
  if (!al.length)
    al.push([
      "v",
      "Todo en orden",
      conArrastre()
        ? "No hay unidades paradas ni bajas de ritmo."
        : "Pega el arrastre para empezar a vigilar la operación.",
    ]);
  // Al cel van todas las rojas (unidades fuera, peso sin cerrar, vamos tarde para la meta)
  const paraCel = al.filter(x => x[0] === "r");
  // Solo se muestran las unidades que cada transporte sacó de la operación
  al.splice(0, al.length, ...al.filter(x => /sacó \d+ unidad/.test(x[1])));
  // Placas nuevas de un transporte con listado: avisar para agregarlas
  {
    const nuevas = placasNuevas(),
      porT = {};
    for (const o of nuevas) (porT[o.i] || (porT[o.i] = [])).push(o);
    for (const [i, L] of Object.entries(porT)) {
      const t = nombreSlot(S.transportes[i], +i).trim();
      al.unshift([
        "a",
        `${t}: ${L.length} ${L.length === 1 ? "placa nueva que no está" : "placas nuevas que no están"} en tu listado`,
        "Salen en el arrastre con este transporte pero no cuentan hasta que las agregues. Toca “Agregar” para meterla al listado.",
        L.map(o => ({
          placa: o.placa,
          t: `${o.n} ${o.n === 1 ? "viaje" : "viajes"} · ${nf2.format(o.tm)} TM`,
          sub: o.last ? "último " + hm(o.last) : "",
          k: "a",
          add: `${i}|${o.placa}|${o.piloto}`,
        })),
      ]);
    }
  }
  // Aviso temprano: unidades que llevan de 2 a 4 h sin aparecer en el arrastre (todavía cuentan en circuito)
  if (!(T.asig && T.rest <= 0)) {
    const lentas = L.filter(u => !u.abierta && u.last && ahora - u.last >= 2 * 3600e3 && ahora - u.last <= 4 * 3600e3);
    if (lentas.length)
      al.push([
        "a",
        `${lentas.length} ${lentas.length === 1 ? "unidad lleva" : "unidades llevan"} más de 2 h sin aparecer`,
        "Todavía cuentan en circuito. Si llegan a 4 h sin salir, pasan a fuera de la operación.",
        lentas
          .sort((a, b) => a.last - b.last)
          .map(u => ({
            n: numUnidad(u.placa),
            placa: u.placa || u.piloto,
            t: dur(ahora - u.last),
            sub: `${u.transporte || "—"} · última carga ${hm(u.last)}`,
            key: norm(u.placa) || norm(u.piloto),
            k: "a",
          })),
      ]);
  }
  if (!al.length)
    al.push([
      "v",
      "Ningún transporte ha sacado unidades",
      conArrastre()
        ? "Todas las unidades que trabajan han aparecido en el arrastre en las últimas 4 h."
        : "Pega el arrastre para empezar a vigilar la operación.",
    ]);
  const orden = { r: 0, a: 1, i: 2, v: 3 };
  al.sort((a, b) => orden[a[0]] - orden[b[0]]);
  if (typeof avisarAlCel === "function") avisarAlCel(paraCel);
  {
    const n = al.filter(a => a[0] === "r").length;
    $("#alN").textContent = n ? `${n} ${n === 1 ? "transporte" : "transportes"}` : "";
  }
  {
    const u = $("#alUpd");
    if (!conArrastre()) {
      u.hidden = true;
    } else {
      const act = S.arrastre.actualizado,
        todo = todos(),
        ultV = todo.length ? Math.max(...todo.map(v => v.hora)) : 0,
        viejo = Date.now() - act > 2 * 3600e3;
      u.hidden = false;
      u.classList.toggle("viejo", viejo);
      u.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3 2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg><span>Arrastre actualizado <b>${esc(diaHora(act))}</b> (hace ${esc(dur(Math.max(0, Date.now() - act)))})${ultV ? ` · último viaje en el arrastre <b>${esc(diaHora(ultV))}</b>` : ""}</span>`;
    }
  }
  $("#alertas").innerHTML = al
    .map(
      ([k, t, d, ch]) =>
        `<li class="${k}"><div><b>${esc(t)}</b><span>${esc(d)}</span>${
          ch
            ? `<div class="pchips">${ch
                .map(c =>
                  c.key
                    ? `<button type="button" class="pc ${c.k} pcu" data-k="${esc(c.key)}" title="Ver la ficha de la unidad">${c.n ? `<em>#${c.n}</em>` : ""}<b>${esc(c.placa)}</b><i>${esc(c.t)}</i><small>${esc(c.sub)}</small></button>`
                    : `<span class="pc ${c.k}" title="${esc(c.sub)}">${c.n ? `<em>#${c.n}</em>` : ""}<b>${esc(c.placa)}</b><i>${esc(c.t)}</i><small>${esc(c.sub)}</small>${c.add ? `<button type="button" class="pcadd" data-add="${esc(c.add)}">+ Agregar</button>` : ""}</span>`
                )
                .join("")}</div>`
            : ""
        }</div></li>`
    )
    .join("");
  renderSalidas();
  // Meta
  const mi = $("#meta");
  if (document.activeElement !== mi) mi.value = S.buque.meta || "";
  for (const [id, k] of [
    ["#atraque", "atraque"],
    ["#horasOp", "horasOp"],
  ])
    if (document.activeElement !== $(id)) $(id).value = S.buque[k] || "";
  // Viajes que faltan = TM que quedan ÷ TM promedio por viaje (de tus listados), redondeado hacia arriba
  const tmProm = sal.length ? sal.reduce((a, v) => a + v.tm, 0) / sal.length : 0;
  const viajesFaltan =
    tmProm && T.rest > 0
      ? `<div class="mo"><b>${nf.format(Math.ceil(T.rest / tmProm - 1e-9))} viajes</b><span>faltan para terminar</span></div>`
      : "";
  // Descarga terminada: ya no hay meta que perseguir, se dice cómo terminó
  if (T.asig && T.rest <= 0) {
    const fin = T.ultima,
      dif = meta && fin ? meta - fin : null;
    $("#metaOut").innerHTML =
      `<div class="mo v"><b>Descarga terminada</b><span>Último viaje ${fin ? esc(diaHora(fin)) : "—"} · ${esc(ntm.format(T.desc))} TM en ${esc(nf.format(T.desp))} viajes</span></div>` +
      (dif != null
        ? `<div class="mo ${dif >= 0 ? "v" : "r"}"><b>${esc(dur(Math.abs(dif)))} ${dif >= 0 ? "antes" : "después"}</b><span>de la hora meta (${esc(diaHora(meta))})</span></div>`
        : "");
    return;
  }
  if (!meta) {
    $("#metaOut").innerHTML =
      viajesFaltan +
      `<div class="mo"><span>Pon la hora meta y te digo qué ritmo y cuántas unidades hacen falta.</span></div>`;
    return;
  }
  const horas = (meta - Date.now()) / 3600e3;
  if (horas <= 0) {
    $("#metaOut").innerHTML =
      `<div class="mo r"><b>Meta vencida</b><span>Quedan ${ntm.format(T.rest)} TM por descargar.</span></div>` +
      viajesFaltan;
    return;
  }
  const need = T.rest / horas,
    act = T.ritmo || 0;
  // Unidades necesarias = ritmo necesario ÷ lo que mueve cada unidad por hora.
  // Cada unidad mueve (TM promedio por viaje) ÷ (vuelta promedio medida en el arrastre).
  // Si todavía ninguna unidad ha dado 2 viajes, no hay vuelta real y no se inventa.
  const tmViaje = sal.length ? sal.reduce((a, v) => a + v.tm, 0) / sal.length : 0,
    vu = U.vuelta || 0,
    porUnidad = tmViaje && vu ? tmViaje / (vu / 3600e3) : 0,
    unidNec = porUnidad ? Math.ceil(need / porUnidad) : 0,
    activas = L.filter(u => u.est !== "f").length;
  const unid = porUnidad
    ? `<div class="mo ${activas >= unidNec ? "v" : "r"}"><b>${nf.format(unidNec)} unidades</b><span>necesarias en circuito · hoy hay ${nf.format(activas)}${unidNec > activas ? `, faltan ${nf.format(unidNec - activas)}` : ""}</span></div>`
    : `<div class="mo"><b>${nf.format(activas)} unidades</b><span>en circuito · las necesarias se calculan cuando alguna unidad dé su 2.ª vuelta</span></div>`;
  $("#metaOut").innerHTML =
    `<div class="mo ${act >= need ? "v" : "r"}"><b>${nf.format(need)} TM/h</b><span>ritmo necesario · ahora vamos a ${nf.format(act)} TM/h</span></div>
    ${unid}
    ${viajesFaltan}
    <div class="mo"><b>${esc(dur(horas * 3600e3))}</b><span>para la meta</span></div>`;
}

function renderUnidades() {
  const vacio = $("#uvac");
  if (!conArrastre() && !hayListados()) {
    $("#unums").innerHTML = "";
    $("#utb").innerHTML = "";
    vacio.hidden = false;
    vacio.textContent =
      "Sube los listados de pilotos y pega el arrastre para ver aquí cada unidad, si está en circuito y a qué horas salió.";
    $("#unidRef").textContent = "";
    return;
  }
  vacio.hidden = true;
  // Fecha y bloque elegidos
  const sal = salidos(),
    ymd = t => {
      const d = new Date(t);
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    };
  if (!fechaSel && sal.length) fechaSel = ymd(Math.max(...sal.map(v => v.hora)));
  const uf = $("#ufecha");
  if (document.activeElement !== uf) uf.value = fechaSel || "";
  if (bloqueSel == null) {
    const [a] = rangoUltimo();
    bloqueSel = fechaSel === ymd(a) ? new Date(a).getHours() / 4 : 0;
  }
  const U = unidades(rangoSel()),
    L = U.lista;
  const [fy, fm, fd] = (fechaSel || ymd(Date.now())).split("-").map(Number);
  $("#ublq").innerHTML = [0, 1, 2, 3, 4, 5]
    .map(i => {
      const a = new Date(fy, fm - 1, fd, i * 4).getTime(),
        b = a + 4 * 3600e3;
      const n = new Set(sal.filter(v => v.hora >= a && v.hora < b).map(v => norm(v.placa || v.piloto))).size;
      return `<button data-bq="${i}" aria-pressed="${i === bloqueSel}">${pad(i * 4)}:00–${i === 5 ? "24" : pad(i * 4 + 4)}:00<small>${n ? n + " unid." : "—"}</small></button>`;
    })
    .join("");
  // Si el buque ya se descargó todo, ninguna unidad sigue "en circuito": terminó
  const Tt = totales(),
    fin = !!Tt.asig && Tt.rest <= 0;
  $("#unidTit").textContent = fin ? "Unidades de la operación" : "Unidades en circuito";
  const oc = $('#uest option[value="c"]');
  if (oc) oc.textContent = fin ? "Terminaron" : "En circuito";
  // Bloque elegido sin salidas: se dice claro y se indica dónde hubo
  const nBloque = L.filter(u => u.enB.length).length,
    ubn = $("#ubNota"),
    hb = `${pad(bloqueSel * 4)}:00–${bloqueSel === 5 ? "24" : pad(bloqueSel * 4 + 4)}:00`;
  ubn.hidden = !!nBloque || !sal.length;
  if (!nBloque && sal.length) {
    const ult = Math.max(...sal.map(v => v.hora));
    ubn.innerHTML = `En el bloque <b>${esc(hb)}</b> no salió ninguna unidad${fin ? " (la descarga ya había terminado)" : ""}. Última salida: <b>${esc(diaHora(ult))}</b> <button type="button" id="ubIr">Ver ese bloque</button>`;
    $("#ubIr").onclick = () => {
      const d = new Date(ult);
      fechaSel = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      bloqueSel = (d.getHours() / 4) | 0;
      renderUnidades();
    };
  }
  const nC = L.filter(u => u.est === "c").length,
    nD = L.filter(u => u.est === "d").length,
    nT = L.filter(u => u.salidas.length).length;
  $("#unidRef").textContent = fin
    ? `La descarga terminó (último viaje ${diaHora(Tt.ultima || U.ref)}). Los bloques muestran los viajes de cada 4 h.`
    : `En circuito = unidades de tus listados que salieron en el arrastre en las últimas 4 h (contando desde la última salida del arrastre, ${diaHora(U.ref)}). Si pasan 4 h sin salir, aparecen en Alertas. Los bloques muestran los viajes de cada 4 h.`;
  $("#unums").innerHTML = [
    ["on", nC + nD, fin ? "Terminaron la descarga" : "En circuito ahora"],
    ...(U.conEntrada ? [["", nD, "Adentro, sin cerrar peso"]] : []),
    ["", nT, "Trabajaron en la operación"],
    ["", L.length, hayListados() ? "Unidades en listados" : "Unidades en el arrastre"],
    ["", U.vuelta ? dur(U.vuelta) : "—", "Vuelta promedio"],
  ]
    .map(x => `<div class="${x[0]}"><b>${esc(x[1])}</b><span>${esc(x[2])}</span></div>`)
    .join("");
  // Top 3 del día elegido (si ese día no hay viajes, de toda la operación)
  const diaDe = t => {
    const d = new Date(t);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  const rankDe = dia =>
    L.map(u => {
      const vs = (u.viajes || []).filter(v => !dia || diaDe(v.hora) === dia);
      return { u, n: vs.length, tm: vs.reduce((a, v) => a + (v.tm || 0), 0) };
    })
      .filter(x => x.n)
      .sort((a, b) => b.tm - a.tm);
  let top = rankDe(fechaSel),
    deDia = !!fechaSel;
  if (!top.length) {
    top = rankDe(null);
    deDia = false;
  }
  const medalla = ["oro", "plata", "bronce"];
  $("#utop").innerHTML = top.length
    ? `<div class="utt"><b>Mejores unidades</b><span>${deDia ? esc(diaCorto(fechaSel)) : "Toda la operación"} · por toneladas</span></div><div class="utcs">` +
      top
        .slice(0, 3)
        .map(
          (x, i) =>
            `<button type="button" class="utc ${medalla[i]}" data-k="${esc(norm(x.u.placa) || norm(x.u.piloto))}"><i>${i + 1}</i><span class="utn"><b>${esc(x.u.placa || "—")}</b><small>${esc(titulo(x.u.piloto) || "—")}</small></span><span class="utv"><b>${esc(nf2.format(x.tm))}</b><small>TM · ${x.n} ${x.n === 1 ? "viaje" : "viajes"}</small></span></button>`
        )
        .join("") +
      `</div>` +
      htmlLentas(L, U.vuelta, fin)
    : "";
  // Filtro por transporte: el valor va sin espacios de sobra ("Reyes Aldana " = "Reyes Aldana") y la lista
  // solo se vuelve a armar si cambian los transportes, para no cerrar el menú ni perder lo elegido
  const sel = $("#utra"),
    cur = sel.value,
    ts = [...new Set(L.map(u => String(u.transporte || "").trim()).filter(Boolean))].sort(),
    opciones =
      `<option value="">Todos los transportes</option>` +
      ts.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join("");
  if (sel.dataset.ops !== opciones) {
    sel.innerHTML = opciones;
    sel.dataset.ops = opciones;
    sel.value = ts.includes(cur) ? cur : "";
  }
  const q = norm($("#ubus").value),
    fe = $("#uest").value,
    ft = sel.value;
  $("#uFecha").textContent = "";
  const orden = { d: 0, c: 1, f: 2 };
  const filas = L.filter(
    u =>
      (!q || norm(u.placa).includes(q) || norm(u.piloto).includes(q) || String(numUnidad(u.placa)) === q) &&
      (!fe || u.est === fe) &&
      (!ft || String(u.transporte || "").trim() === ft)
  ).sort((a, b) => orden[a.est] - orden[b.est] || b.last - a.last);
  const etiqueta = { c: fin ? "Terminó" : "En circuito", d: "Sin cerrar peso", f: "Sin salidas" };
  uniFilas = filas;
  const uMax = Math.max(1, ...filas.map(u => u.tm || 0));
  const fila = u => {
    // Toda la fila abre la ficha de la unidad
    const vs = u.viajes || [];
    const ch = vs.length
      ? `<button type="button" class="verU" data-k="${esc(norm(u.placa) || norm(u.piloto))}"><small>Ver ficha</small><i aria-hidden="true">›</i></button>`
      : `<em>—</em>`;
    const tr = String(u.transporte || "").trim();
    return `<tr data-t="${esc(tr)}"${uGrCerr.has(tr) ? " hidden" : ""}><td class="c-est"><span class="est ${u.est}${fin && u.est === "c" ? " t" : ""}"><i></i>${etiqueta[u.est]}</span></td><td class="pl">${numHtml(u.placa)}${esc(u.placa || "—")}</td><td class="c-pil" title="${esc(u.piloto || "")}">${esc(titulo(u.piloto) || "—")}</td><td class="c-tr"><span class="sw" style="background:${colorTrans(u.transporte || "")}"></span>${esc(u.transporte || "—")}</td><td class="n c-m" data-l="Viajes bloque" data-b="${pad(bloqueSel * 4)}–${bloqueSel === 5 ? "24" : pad(bloqueSel * 4 + 4)} h"><b>${u.enB.length}</b></td><td class="n c-m" data-l="Viajes total">${u.salidas.length}</td><td class="n c-m c-tm" data-l="Total TM"><b>${esc(nf2.format(u.tm))}</b><i class="utbar" style="--w:${(u.tm / uMax) * 100}%"></i></td><td class="c-m c-ul" data-l="Última salida">${u.last ? esc(diaHora(u.last)) : u.entrada ? "entró " + esc(hm(u.entrada)) : "—"}</td><td class="n c-m" data-l="Vuelta prom.">${u.vuelta ? esc(dur(u.vuelta)) : "—"}</td><td class="c-ch"><div class="chips">${ch}</div></td></tr>`;
  };
  // Agrupadas por transporte (el de más TM primero); cada grupo se abre y se cierra
  const grupos = new Map();
  filas.slice(0, 400).forEach(u => {
    const tr = String(u.transporte || "").trim();
    if (!grupos.has(tr)) grupos.set(tr, []);
    grupos.get(tr).push(u);
  });
  const html = [...grupos]
    .map(([tr, us]) => ({
      tr,
      us,
      tm: us.reduce((a, u) => a + (u.tm || 0), 0),
      act: us.filter(u => u.salidas.length).length,
    }))
    .sort((a, b) => b.tm - a.tm)
    .map(
      g =>
        `<tr class="ugr${uGrCerr.has(g.tr) ? " cerr" : ""}" data-g="${esc(g.tr)}"><td colspan="10"><div class="ugw"><span class="ugn"><i class="ugf" aria-hidden="true">›</i><span class="sw" style="background:${colorTrans(g.tr)}"></span><b>${esc(titulo(g.tr) || "Sin transporte")}</b></span><span class="ugd"><span><b>${g.act}</b> ${g.act === 1 ? "unidad trabajó" : "unidades trabajaron"}</span><span><b>${g.us.reduce((a, u) => a + u.salidas.length, 0)}</b> viajes</span><span class="ugtm"><b>${esc(nf2.format(g.tm))}</b> TM</span></span></div></td></tr>` +
        g.us.map(fila).join("")
    )
    .join("");
  $("#utb").innerHTML = html || `<tr><td colspan="10" class="note">Ninguna unidad coincide con el filtro.</td></tr>`;
}

function statsSlot(t, i) {
  const placas = new Set(t.pilotos.map(p => norm(p.placa)).filter(Boolean)),
    nm = norm(nombreSlot(t, i));
  const mios = salidos().filter(v => (v.placa && placas.has(norm(v.placa))) || (t.nombre && norm(v.transporte) === nm));
  const porPlaca = {};
  for (const v of mios) {
    const k = norm(v.placa);
    const o = porPlaca[k] || (porPlaca[k] = { n: 0, tm: 0, ult: 0 });
    o.n++;
    o.tm += v.tm;
    o.ult = Math.max(o.ult, v.hora);
  }
  return {
    viajes: mios.length,
    tm: mios.reduce((a, v) => a + v.tm, 0),
    activos: t.pilotos.filter(p => porPlaca[norm(p.placa)]).length,
    porPlaca,
  };
}
function htmlStats(t, i) {
  const st = statsSlot(t, i);
  return `<div><b>${nf.format(t.pilotos.length)}</b><span>pilotos</span></div><div><b>${nf.format(st.activos)}</b><span>con viajes</span></div><div><b>${nf.format(st.viajes)}</b><span>viajes</span></div>`;
}
function htmlLista(t, i) {
  if (!t.pilotos.length) return "";
  const st = statsSlot(t, i);
  const filas = t.pilotos
    .map(p => ({ p, o: st.porPlaca[norm(p.placa)] || { n: 0, tm: 0, ult: 0 } }))
    .sort((a, b) => b.o.n - a.o.n);
  return `<details><summary>Ver listado (${t.pilotos.length})</summary><div class="pilw"><table class="pil"><thead><tr><th>Piloto</th><th>Placa</th><th class="n">Viajes</th><th class="n">TM</th><th>Último</th></tr></thead><tbody>${filas.map(({ p, o }) => `<tr><td>${esc(p.piloto)}</td><td>${esc(p.placa)}</td><td class="n">${o.n}</td><td class="n">${esc(nf2.format(o.tm))}</td><td>${o.ult ? esc(diaHora(o.ult)) : "—"}</td></tr>`).join("")}</tbody></table></div></details>`;
}
function renderSlots() {
  if (document.activeElement?.dataset?.tn != null) {
    actualizarSlots();
    return;
  }
  $("#slots").innerHTML = slots()
    .map(
      (t, i) => `<div class="slot" data-i="${i}" style="--c:${colorTrans(nombreSlot(t, i))}">
    <span class="n">Transporte ${i + 1}</span>
    <input data-tn="${i}" value="${esc(t.nombre)}" placeholder="Nombre del transporte" aria-label="Nombre del transporte ${i + 1}">
    ${
      S.productos.length > 1
        ? `<label class="tprod">Producto que jala<select data-tp="${i}"><option value="">Del arrastre</option>${S.productos.map(p => `<option value="${esc(p.id)}"${t.producto === p.id ? " selected" : ""}>${esc(p.nombre)}</option>`).join("")}</select></label>`
        : ""
    }
    <div class="st">${htmlStats(t, i)}</div>
    <small class="note">${t.archivo ? `${esc(t.archivo)} · ${esc(diaHora(t.fecha))}` : "Sin listado de pilotos"}</small>
    <div class="acts"><button data-sl="${i}" title="Agregar Excel de pilotos"><svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h9l5 5v15H6z" fill="#1d7a46"/><path d="M15 2v5h5" fill="#5fbf86"/><path d="M9 11l5 7m0-7l-5 7" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg> ${t.pilotos.length ? "Cambiar Excel" : "Agregar Excel"}</button>${t.pilotos.length ? `<button data-qs="${i}">Quitar</button>` : ""}</div>
    <div class="lista">${htmlLista(t, i)}</div></div>`
    )
    .join("");
}
function actualizarSlots() {
  slots().forEach((t, i) => {
    const el = document.querySelector(`.slot[data-i="${i}"]`);
    if (!el) return;
    el.querySelector(".st").innerHTML = htmlStats(t, i);
    el.style.setProperty("--c", colorTrans(nombreSlot(t, i)));
  });
}

function avance(p) {
  return num(p.asignado) ? Math.min(100, (num(p.descargado) / num(p.asignado)) * 100) : null;
}
function renderTabla() {
  const nb = nBodegas(),
    auto = conArrastre(),
    dis = auto ? ' disabled title="Viene del arrastre general"' : "",
    disC = auto && S.arrastre.conCircuito ? ' disabled title="Viene del arrastre general"' : "";
  $("#provNota").textContent = auto
    ? "Asignado es opcional. Descargado y despachadas vienen del arrastre general."
    : "Sin arrastre cargado: puedes escribir descargado y despachadas a mano. Asignado es opcional.";
  $("#noprov").hidden = S.proveedores.length > 0;
  $("#tb").innerHTML = S.proveedores
    .map(p => {
      const av = avance(p);
      return `<tr data-id="${esc(p.id)}">
    <td><input data-k="nombre" value="${esc(p.nombre)}" aria-label="Proveedor"></td>
    <td><select data-k="prod" aria-label="Producto">${S.productos.map(x => `<option value="${esc(x.id)}"${x.id === p.prod ? " selected" : ""}>${esc(x.nombre)}</option>`).join("")}</select></td>
    <td style="width:88px"><select data-k="bodega" aria-label="Bodega"><option value="0">—</option>${Array.from({ length: nb }, (_, i) => `<option value="${i + 1}"${+p.bodega === i + 1 ? " selected" : ""}>B${i + 1}</option>`).join("")}</select></td>
    <td style="width:130px"><input data-k="asignado" type="number" min="0" step="any" value="${num(p.asignado) ? esc(p.asignado) : ""}" placeholder="—" aria-label="Asignado TM"></td>
    <td style="width:120px"><input data-k="descargado" type="number" min="0" step="any" value="${esc(p.descargado)}" aria-label="Descargado TM"${dis}></td>
    <td><div class="mini"><i style="width:${av ?? 0}%"></i></div><small class="note">${av === null ? "—" : nf.format(av) + "%"}</small></td>
    <td style="width:100px"><input data-k="despachadas" type="number" min="0" step="1" value="${esc(p.despachadas)}" aria-label="Despachadas"${dis}></td>
    <td style="width:100px"><input data-k="circuito" type="number" min="0" step="1" value="${esc(p.circuito)}" aria-label="En circuito"${disC}></td>
    <td><button class="del" data-a="del" aria-label="Eliminar proveedor">✕</button></td></tr>`;
    })
    .join("");
}
function renderForm() {
  for (const i of document.querySelectorAll("[data-b]"))
    if (document.activeElement !== i)
      i.value = S.buque[i.dataset.b] || (i.dataset.b === "total" ? "" : (S.buque[i.dataset.b] ?? ""));
  const caps = S.buque.capBodegas || [];
  {
    const sel = S.buque.bodSel || [];
    $("#bodSel").innerHTML =
      Array.from(
        { length: nBodegas() },
        (_, i) =>
          `<button type="button" data-bs="${i + 1}" aria-pressed="${!sel.length || sel.includes(i + 1)}">B${i + 1}</button>`
      ).join("") +
      `<span class="note">${sel.length ? `Tu producto va en ${sel.map(b => "B" + b).join(", ")}. Las demás bodegas salen como “sin carga”.` : "Todas las bodegas traen tu producto."}</span>`;
  }
  if (!document.activeElement?.dataset?.cap && document.activeElement?.dataset?.pb == null)
    $("#capb").innerHTML = Array.from(
      { length: nBodegas() },
      (_, i) =>
        `<label>Bodega ${i + 1} (TM)<input type="number" min="0" step="any" data-cap="${i}" value="${num(caps[i]) ? esc(caps[i]) : ""}" placeholder="${bodegaUsada(i + 1) ? "Parejo" : "Sin carga"}"${bodegaUsada(i + 1) ? "" : " disabled"}>${
          S.productos.length > 1
            ? `<select data-pb="${i}" aria-label="Producto de la bodega ${i + 1}"><option value="">Producto…</option>${S.productos.map(p => `<option value="${esc(p.id)}"${(S.buque.prodBodegas || [])[i] === p.id ? " selected" : ""}>${esc(p.nombre)}</option>`).join("")}</select>`
            : ""
        }</label>`
    ).join("");
  $("#pl").innerHTML = S.productos
    .map(
      p =>
        `<div data-pid="${esc(p.id)}"><input type="color" data-pk="color" value="${esc(p.color)}" aria-label="Color"><input data-pk="nombre" value="${esc(p.nombre)}" aria-label="Nombre del producto"><button class="del" data-a="dpr" aria-label="Eliminar producto">✕</button></div>`
    )
    .join("");
}

// ---------- Ficha de la unidad (Ver detalle) ----------
let uniFilas = [];
const uGrCerr = new Set(); // transportes cerrados en la tabla de unidades
function fichaUnidad(k) {
  const igual = x => (norm(x.placa) || norm(x.piloto)) === k;
  const u = uniFilas.find(igual) || unidades().lista.find(igual);
  if (!u) return;
  const vs = (u.viajes || []).slice().sort((a, b) => a.hora - b.hora),
    T = totales(),
    fin = !!T.asig && T.rest <= 0 && !!T.ultima;
  const tm = vs.reduce((a, v) => a + v.tm, 0),
    mxTm = Math.max(...vs.map(v => v.tm), 1),
    vueltas = vs.slice(1).map((v, i) => v.hora - vs[i].hora),
    mejor = vueltas.length ? Math.min(...vueltas) : 0;
  const etiqueta = { c: fin ? "Terminó" : "En circuito", d: "Sin cerrar peso", f: "Sin salidas" };
  const kpi = (l, v, s) => `<div class="fuk"><span>${l}</span><b>${v}</b>${s ? `<small>${s}</small>` : ""}</div>`;
  $("#dlgUniC").innerHTML =
    `<div class="fuh"><div class="fuid">${numHtml(u.placa)}<b>${esc(u.placa || "—")}</b></div><div class="fun"><h2>${esc(u.piloto || "—")}</h2><span><span class="sw" style="background:${colorTrans(u.transporte || "")}"></span>${esc(u.transporte || "—")}</span></div><span class="est ${u.est}${fin && u.est === "c" ? " t" : ""}"><i></i>${etiqueta[u.est]}</span></div>` +
    `<div class="fuks">` +
    kpi("Viajes", nf.format(vs.length)) +
    kpi("Total TM", esc(ntm.format(tm))) +
    kpi("Promedio por viaje", vs.length ? esc(nf2.format(tm / vs.length)) + " TM" : "—") +
    kpi("Vuelta promedio", u.vuelta ? esc(dur(u.vuelta)) : "—", mejor ? "la más rápida " + esc(dur(mejor)) : "") +
    kpi("Primera salida", vs.length ? esc(hm(vs[0].hora)) : "—", vs.length ? esc(diaCorto(gt(vs[0].hora).dia)) : "") +
    kpi(
      "Última salida",
      vs.length ? esc(hm(vs[vs.length - 1].hora)) : "—",
      vs.length ? esc(diaCorto(gt(vs[vs.length - 1].hora).dia)) : ""
    ) +
    `</div>` +
    `<table class="futab"><thead><tr><th>Viaje</th><th>Salida</th><th class="n">TM</th><th></th><th class="n">Vuelta</th><th>Boleta</th></tr></thead><tbody>` +
    vs
      .map((v, i) => {
        const vu = i ? v.hora - vs[i - 1].hora : 0;
        return `<tr><td><b>${i + 1}</b></td><td>${esc(diaCorto(gt(v.hora).dia))} · <b>${esc(hm(v.hora))}</b></td><td class="n"><b>${esc(nf2.format(v.tm))}</b></td><td class="fubar"><i style="width:${(v.tm / mxTm) * 100}%"></i></td><td class="n">${i ? `<span class="${vu === mejor ? "fubest" : ""}">${esc(dur(vu))}</span>` : `<small>primera</small>`}</td><td><small>${esc(String(v.boleta || "").replace(/^0+/, "") || "—")}</small></td></tr>`;
      })
      .reverse()
      .join("") +
    `</tbody></table><p class="note funota">Vuelta = tiempo entre una salida cargada y la siguiente. Hora de Guatemala, del arrastre.</p>`;
  abrirDlgUni();
}
let fichaDesde = null; // transporte desde el que se abrió la ficha de una unidad (para volver)
function abrirDlgUni() {
  const d = $("#dlgUni"),
    tip = $("#etip");
  if (tip) {
    tip.classList.remove("on");
    tip.hidden = true;
  }
  d.scrollTop = 0;
  if (d.open) return;
  if (d.showModal) d.showModal();
  else d.setAttribute("open", "");
}
$("#dlgUni").addEventListener("close", () => (fichaDesde = null));

// Unidades de un transporte: se abre al tocar el semáforo o el ranking
const pesoEst = { d: 0, c: 1, f: 2 };
function fichaTransporte(t) {
  const tn = String(t || "").trim(),
    U = unidades(),
    T = totales(),
    fin = !!T.asig && T.rest <= 0 && !!T.ultima,
    ahora = U.ref;
  const L = U.lista
    .filter(u => String(u.transporte || "Sin transporte").trim() === tn)
    .sort((a, b) => pesoEst[a.est] - pesoEst[b.est] || b.last - a.last);
  if (!L.length) return;
  fichaDesde = tn;
  const tm = L.reduce((a, u) => a + u.tm, 0),
    vj = L.reduce((a, u) => a + u.salidas.length, 0),
    tm3 = todos()
      .filter(v => String(v.transporte || "").trim() === tn && v.hora > ahora - 3 * HORA)
      .reduce((a, v) => a + v.tm, 0),
    nAct = L.filter(u => u.est !== "f").length,
    vus = L.filter(u => u.vuelta).map(u => u.vuelta),
    vp = vus.length ? vus.reduce((a, d) => a + d, 0) / vus.length : 0;
  const etiqueta = { c: fin ? "Terminó" : "En circuito", d: "Sin cerrar peso", f: "Sin salidas" };
  const kpi = (l, v, s) => `<div class="fuk"><span>${l}</span><b>${v}</b>${s ? `<small>${s}</small>` : ""}</div>`;
  const fila = u => {
    const k = norm(u.placa) || norm(u.piloto),
      hace = u.last ? ahora - u.last : 0,
      tarde = !fin && u.est === "c" && hace >= 2 * HORA;
    return `<button type="button" class="ftu ${u.est}${tarde ? " tarde" : ""}" data-k="${esc(k)}"><span class="ftn"><b>${esc(conNum(u.placa) || "—")}</b><small><i class="ftd"></i>${etiqueta[u.est]} · ${esc(titulo(u.piloto) || "—")}</small></span><span class="ftv"><b>${u.salidas.length}</b><small>${u.salidas.length === 1 ? "viaje" : "viajes"}</small></span><span class="ftv"><b>${esc(nf2.format(u.tm))}</b><small>TM</small></span><span class="ftv ftl"><b>${u.last ? esc(hm24(u.last)) : "—"}</b><small>${u.last ? (fin ? "última salida" : "hace " + esc(dur(hace))) : "sin salidas"}</small></span></button>`;
  };
  $("#dlgUniC").innerHTML =
    `<div class="fuh"><div class="fun"><h2><span class="sw" style="background:${colorTrans(tn)}"></span> ${esc(titulo(tn) || "Sin transporte")}</h2><span>${L.length} ${L.length === 1 ? "unidad" : "unidades"} · tocá una para ver sus viajes</span></div></div>` +
    `<div class="fuks">` +
    kpi(fin ? "Trabajaron" : "En circuito", `${nAct}<small> de ${L.length}</small>`) +
    kpi("Total TM", esc(ntm.format(tm)), `${nf.format(vj)} viajes`) +
    kpi(
      fin ? "Vuelta promedio" : "Ritmo 3 h",
      fin ? (vp ? esc(dur(vp)) : "—") : `${esc(nf.format(tm3 / 3))}<small> TM/h</small>`,
      fin ? "" : vp ? "vuelta " + esc(dur(vp)) : ""
    ) +
    `</div><div class="ftlista">${L.map(fila).join("")}</div>` +
    `<p class="note funota">En amarillo: en circuito pero con más de 2 h sin aparecer en el arrastre.</p>`;
  abrirDlgUni();
}
$("#dlgUniC").addEventListener("click", e => {
  const b = e.target.closest(".ftu");
  if (b) {
    const desde = fichaDesde;
    fichaUnidad(b.dataset.k);
    fichaDesde = desde;
    $("#dlgUniC").insertAdjacentHTML(
      "afterbegin",
      `<button type="button" class="ftback" data-t="${esc(desde)}">‹ ${esc(titulo(desde))}</button>`
    );
    return;
  }
  const v = e.target.closest(".ftback");
  if (v) fichaTransporte(v.dataset.t);
});
$("#sema").addEventListener("click", e => {
  const b = e.target.closest(".sem[data-t]");
  if (b) fichaTransporte(b.dataset.t);
});
document.addEventListener("click", e => {
  const f = e.target.closest("#rk .rkf[data-t], #rk2 .rkf[data-t]");
  if (f) return fichaTransporte(f.dataset.t);
  const u = e.target.closest("#rk .rkf[data-k], #rk2 .rkf[data-k]");
  if (u) fichaUnidad(u.dataset.k);
});

// Vueltas más lentas: unidades que siguen trabajando y tardan más en dar la vuelta
function htmlLentas(L, prom, fin) {
  const ls = L.filter(u => u.vuelta && u.salidas.length >= 3 && (fin || u.est !== "f"))
    .sort((a, b) => b.vuelta - a.vuelta)
    .slice(0, 3);
  if (!ls.length || !prom) return "";
  return (
    `<div class="utt lento"><b>Vueltas más lentas</b><span>${fin ? "Toda la operación" : "De las que siguen en circuito"} · promedio ${esc(dur(prom))}</span></div><div class="utcs">` +
    ls
      .map(
        (u, i) =>
          `<button type="button" class="utc lenta" data-k="${esc(norm(u.placa) || norm(u.piloto))}"><i>${i + 1}</i><span class="utn"><b>${esc(u.placa || "—")}</b><small>${esc(titulo(u.piloto) || "—")} · ${esc(u.transporte || "")}</small></span><span class="utv"><b>${esc(dur(u.vuelta))}</b><small>${u.vuelta > prom ? "+" + esc(dur(u.vuelta - prom)) : "en el promedio"}</small></span></button>`
      )
      .join("") +
    `</div>`
  );
}
// Alertas: al tocar una placa se abre su ficha (viajes y última carga)
$("#alertas").addEventListener("click", e => {
  const b = e.target.closest(".pcu");
  if (b) fichaUnidad(b.dataset.k);
});
$("#utop").addEventListener("click", e => {
  const b = e.target.closest(".utc");
  if (b) fichaUnidad(b.dataset.k);
});
$("#utb").addEventListener("click", e => {
  const g = e.target.closest(".ugr");
  if (g) {
    const t = g.dataset.g;
    uGrCerr.has(t) ? uGrCerr.delete(t) : uGrCerr.add(t);
    renderUnidades();
    return;
  }
  // Toda la fila abre la ficha de la unidad
  const tr = e.target.closest("tr"),
    b = (tr && tr.querySelector(".verU")) || e.target.closest(".verU");
  if (b) fichaUnidad(b.dataset.k);
});
