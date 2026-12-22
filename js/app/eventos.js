/* eventos.js · Descarga de buque TAGSA
   Eventos: botones, formularios, pegar arrastre y listados.
   Se carga en el orden de index.html; todos comparten el mismo alcance global. */
// Agregar al listado una placa nueva desde Alertas
$("#alertas").addEventListener("click", e => {
  const bt = e.target.closest("button[data-add]");
  if (!bt) return;
  const [i, placa, piloto] = bt.dataset.add.split("|"),
    t = S.transportes[+i];
  if (!t || (t.pilotos || []).some(p => norm(p.placa) === norm(placa))) return;
  t.pilotos.push({ piloto: piloto || "", placa, licencia: "", telefono: "" });
  aplicarArrastre();
  cambio(true);
  toast(`${placa} agregada al listado de ${nombreSlot(t, +i)}`);
});

// ---------- Eventos ----------
$("#tb").addEventListener("input", e => {
  const t = e.target,
    p = S.proveedores.find(x => x.id === t.closest("tr")?.dataset.id);
  if (!p || !t.dataset.k) return;
  const prev = p.nombre;
  p[t.dataset.k] = t.type === "number" || t.dataset.k === "bodega" ? num(t.value) : t.value;
  if (t.dataset.k === "nombre" && conArrastre())
    for (const v of S.viajes) if (norm(v.proveedor) === norm(prev)) v.proveedor = p.nombre;
  cambio(t.tagName === "SELECT", t.tagName !== "SELECT");
  if (t.type === "number") {
    const r = t.closest("tr"),
      av = avance(p);
    r.querySelector(".mini i").style.width = (av ?? 0) + "%";
    r.querySelector(".mini + small").textContent = av === null ? "—" : nf.format(av) + "%";
  }
});
$("#tb").addEventListener("click", e => {
  const bt = e.target.closest("button[data-a=del]");
  if (!bt) return;
  const i = S.proveedores.findIndex(x => x.id === bt.closest("tr").dataset.id);
  S.proveedores.splice(i, 1);
  toast("Proveedor eliminado. Puedes deshacer.");
  cambio(true);
});
$("#addp").onclick = () => {
  S.proveedores.push({
    id: uid(),
    nombre: "Nuevo proveedor",
    prod: S.productos[0]?.id || "",
    bodega: 0,
    asignado: 0,
    descargado: 0,
    despachadas: 0,
    circuito: 0,
  });
  cambio(true);
  const r = $("#tb").lastElementChild?.querySelector("input");
  if (r) {
    r.focus();
    r.select();
  }
};
$("#bf").addEventListener("input", e => {
  const k = e.target.dataset.b;
  if (!k) return;
  S.buque[k] = e.target.type === "number" ? num(e.target.value) : e.target.value;
  cambio(k === "bodegas", true);
});
$("#bodSel").addEventListener("click", e => {
  const bt = e.target.closest("button[data-bs]");
  if (!bt) return;
  const b = +bt.dataset.bs,
    n = nBodegas();
  let sel = (S.buque.bodSel || []).length ? S.buque.bodSel.slice() : Array.from({ length: n }, (_, i) => i + 1);
  sel = sel.includes(b) ? sel.filter(x => x !== b) : sel.concat(b).sort((a, c) => a - c);
  if (!sel.length) {
    toast("Deja al menos una bodega con producto.");
    return;
  }
  S.buque.bodSel = sel.length === n ? [] : sel;
  cambio(true);
});
$("#capb").addEventListener("input", e => {
  const i = e.target.dataset.cap;
  if (i == null) return;
  S.buque.capBodegas = S.buque.capBodegas || [];
  S.buque.capBodegas[+i] = num(e.target.value);
  cambio(false, true);
});
$("#capb").addEventListener("change", e => {
  const i = e.target.dataset.pb;
  if (i == null) return;
  S.buque.prodBodegas = S.buque.prodBodegas || [];
  S.buque.prodBodegas[+i] = e.target.value;
  cambio(false, true);
});
$("#pl").addEventListener("input", e => {
  const p = S.productos.find(x => x.id === e.target.closest("[data-pid]")?.dataset.pid);
  if (!p) return;
  p[e.target.dataset.pk] = e.target.value;
  cambio(false, true);
  renderTabla();
});
$("#pl").addEventListener("click", e => {
  if (e.target.dataset.a !== "dpr") return;
  const id = e.target.closest("[data-pid]").dataset.pid;
  if (S.proveedores.some(p => p.prod === id)) {
    toast("Ese producto tiene proveedores: cámbialos primero.");
    return;
  }
  S.productos = S.productos.filter(p => p.id !== id);
  cambio(true);
});
$("#addpr").onclick = () => {
  S.productos.push({ id: uid(), nombre: "Nuevo producto", color: PALETA[S.productos.length % PALETA.length] });
  cambio(true);
};
$("#undo").onclick = () => {
  const h = historial.pop();
  if (!h) {
    toast("Nada que deshacer");
    return;
  }
  S = JSON.parse(h);
  guardarLocal();
  render(true);
  programarGuardado();
  toast("Cambio deshecho");
};

// Arrastre pegado o importado
$("#procesar").onclick = () => {
  const txt = $("#pega").value;
  if (!txt.trim()) {
    toast("Primero pega las filas del arrastre.");
    $("#pega").focus();
    return;
  }
  const lineas = txt
    .replace(/\r/g, "")
    .split("\n")
    .filter(l => l.trim());
  const sep = lineas[0].includes("\t") ? "\t" : lineas[0].includes(";") ? ";" : ",";
  cargarViajes(filasAViajes(lineas.map(l => l.split(sep))), "Arrastre pegado");
  $("#pega").value = "";
  $("#pegaPanel").hidden = true;
  $("#abrirPega").setAttribute("aria-expanded", "false");
};
$("#fiArr").addEventListener("change", async e => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  if (!window.XLSX) {
    toast("El lector de Excel necesita internet. Intenta de nuevo.");
    return;
  }
  try {
    const wb = XLSX.read(await f.arrayBuffer(), { cellDates: true });
    const nom = wb.SheetNames.find(x => norm(x).startsWith("arrastre")) || wb.SheetNames[0];
    cargarViajes(
      filasAViajes(XLSX.utils.sheet_to_json(wb.Sheets[nom], { header: 1, defval: "", raw: true })),
      "Arrastre importado"
    );
  } catch (err) {
    toast("No pude leer ese archivo. ¿Es un Excel válido?");
  }
});
$("#ubus").addEventListener("input", () => renderUnidades());
$("#ublq").addEventListener("click", e => {
  const b = e.target.closest("button[data-bq]");
  if (!b) return;
  bloqueSel = +b.dataset.bq;
  renderUnidades();
});
$("#ufecha").addEventListener("change", e => {
  if (!e.target.value) return;
  fechaSel = e.target.value;
  bloqueSel = 0;
  const [y, m, d] = fechaSel.split("-").map(Number);
  const sal = salidos().filter(
    v => v.hora >= new Date(y, m - 1, d).getTime() && v.hora < new Date(y, m - 1, d + 1).getTime()
  );
  if (sal.length) bloqueSel = (new Date(Math.max(...sal.map(v => v.hora))).getHours() / 4) | 0;
  render(false);
});
// Hora fin = atraque + horas de operación (como sale en Portuaria Quetzal)
const metaDeAtraque = () => {
  const a = S.buque.atraque ? new Date(S.buque.atraque) : null,
    h = num(S.buque.horasOp);
  if (a && !isNaN(a) && h > 0) S.buque.meta = fechaLocal(new Date(a.getTime() + h * 3600e3));
};
$("#atraque").addEventListener("change", e => {
  S.buque.atraque = e.target.value;
  metaDeAtraque();
  cambio(false, true);
});
$("#horasOp").addEventListener("change", e => {
  S.buque.horasOp = num(e.target.value) || "";
  metaDeAtraque();
  cambio(false, true);
});
$("#meta").addEventListener("change", e => {
  S.buque.meta = e.target.value;
  cambio(false, true);
});
const ponerPres = on => {
  document.body.classList.toggle("pres", on);
  $("#pres span").textContent = on ? "Salir de presentación" : "Presentación";
  dibujar();
};
$("#pres").onclick = () => {
  const on = !document.body.classList.contains("pres");
  if (on) irTab("resumen", true);
  ponerPres(on);
  try {
    history.replaceState(null, "", on ? "#presentacion" : location.pathname + location.search);
  } catch (e) {}
  if (on && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
  else if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {});
};
if (location.hash === "#presentacion") ponerPres(true);
$("#utra").addEventListener("change", () => renderUnidades());
$("#uest").addEventListener("change", () => renderUnidades());
$("#fechaBita").addEventListener("change", e => {
  if (e.target.value) {
    fechaSel = e.target.value;
    bloqueSel = 0;
    const [y, m, d] = fechaSel.split("-").map(Number);
    const sal = salidos().filter(
      v => v.hora >= new Date(y, m - 1, d).getTime() && v.hora < new Date(y, m - 1, d + 1).getTime()
    );
    if (sal.length) bloqueSel = (new Date(Math.max(...sal.map(v => v.hora))).getHours() / 4) | 0;
    render(false);
  }
});
$("#abrirPega").onclick = () => {
  const p = $("#pegaPanel"),
    abrir = p.hidden;
  p.hidden = !abrir;
  $("#abrirPega").setAttribute("aria-expanded", abrir);
  if (abrir) $("#pega").focus();
};
$("#borrarArr").onclick = () => {
  if (!conArrastre()) {
    toast("No hay arrastre cargado.");
    return;
  }
  foto();
  S.viajes = [];
  S.arrastre = { actualizado: Date.now(), conCircuito: false };
  S.muestra = false;
  for (const p of S.proveedores) {
    p.descargado = 0;
    p.despachadas = 0;
  }
  guardarLocal();
  render(true);
  programarGuardado();
  toast("Arrastre borrado. Puedes deshacer.");
};

// Transportes: nombre, Excel de pilotos, quitar
let slotSel = 0;
$("#slots").addEventListener("input", e => {
  const i = e.target.dataset.tn;
  if (i == null) return;
  const t = slots()[+i],
    antes = nombreSlot(t, +i);
  t.nombre = e.target.value;
  const ahora = nombreSlot(t, +i);
  for (const v of S.viajes || []) if (norm(v.transporte) === norm(antes)) v.transporte = ahora;
  aplicarArrastre();
  cambio(false, true);
});
// Producto que jala cada transporte (cuando el arrastre no trae producto)
$("#slots").addEventListener("change", e => {
  const i = e.target.dataset.tp;
  if (i == null) return;
  foto();
  slots()[+i].producto = e.target.value;
  aplicarArrastre();
  cambio(false, true);
});
$("#slots").addEventListener("click", e => {
  const b = e.target.closest("button");
  if (!b) return;
  if (b.dataset.sl != null) {
    slotSel = +b.dataset.sl;
    $("#fiPil").click();
  }
  if (b.dataset.qs != null) {
    const t = slots()[+b.dataset.qs];
    foto();
    t.pilotos = [];
    t.archivo = "";
    aplicarArrastre();
    cambio(true);
    toast("Listado quitado. Puedes deshacer.");
  }
});
$("#fiPil").addEventListener("change", async e => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  if (!window.XLSX) {
    toast("El lector de Excel necesita internet. Intenta de nuevo.");
    return;
  }
  try {
    const wb = XLSX.read(await f.arrayBuffer());
    const pil = leerPilotos(
      XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "", raw: false })
    );
    if (!pil) {
      toast("No encontré columnas de Piloto o Placa en ese Excel.");
      return;
    }
    if (!pil.length) {
      toast("Ese Excel no trae pilotos.");
      return;
    }
    foto();
    const t = slots()[slotSel];
    t.pilotos = pil;
    t.archivo = f.name;
    t.fecha = Date.now();
    if (!t.nombre)
      t.nombre = f.name
        .replace(/\.(xlsx|xls|csv)$/i, "")
        .replace(/[_-]+/g, " ")
        .trim();
    S.muestra = false;
    aplicarArrastre();
    guardarLocal();
    render(true);
    programarGuardado();
    toast(`${nombreSlot(t, slotSel)}: ${pil.length} pilotos cargados`);
  } catch (err) {
    toast("No pude leer ese archivo. ¿Es un Excel válido?");
  }
});
// Excel de proveedores (agrega o actualiza, no borra)
$("#fiProv").addEventListener("change", async e => {
  const f = e.target.files[0];
  e.target.value = "";
  if (!f) return;
  if (!window.XLSX) {
    toast("El lector de Excel necesita internet. Intenta de nuevo.");
    return;
  }
  try {
    const wb = XLSX.read(await f.arrayBuffer());
    const k = wb.SheetNames.find(x => norm(x).startsWith("proveedor")) || wb.SheetNames[0];
    const filas = XLSX.utils.sheet_to_json(wb.Sheets[k], { defval: "" });
    foto();
    let nuevos = 0,
      act = 0;
    for (const r of filas) {
      const nm = String(tomar(r, "proveedor", "nombre", "cliente")).trim();
      if (!nm) continue;
      const pr = productoPorNombre(tomar(r, "producto", "grano")),
        bod = num(String(tomar(r, "bodega")).replace(/\D/g, "")),
        asig = num(tomar(r, "asignado", "cantidad", "tm"));
      let p = S.proveedores.find(x => norm(x.nombre) === norm(nm));
      if (!p) {
        p = {
          id: uid(),
          nombre: nm,
          prod: pr ? pr.id : S.productos[0]?.id || "",
          bodega: 0,
          asignado: 0,
          descargado: 0,
          despachadas: 0,
          circuito: 0,
        };
        S.proveedores.push(p);
        nuevos++;
      } else act++;
      if (pr) p.prod = pr.id;
      if (bod) p.bodega = bod;
      if (asig) p.asignado = asig;
    }
    if (!nuevos && !act) {
      historial.pop();
      toast("No encontré la columna Proveedor en ese Excel.");
      return;
    }
    S.muestra = false;
    aplicarArrastre();
    guardarLocal();
    render(true);
    programarGuardado();
    toast(`Proveedores: ${nuevos} nuevos, ${act} actualizados`);
  } catch (err) {
    toast("No pude leer ese archivo. ¿Es un Excel válido?");
  }
});
// ---------- Modo oscuro (sala de control) / modo claro ----------
// Temas: Cristal (vidrio y vino), Oscuro (sala de control) y Claro. El botón pasa de uno a otro.
const TEMAS = ["cristal", "oscuro", "claro"],
  NOM_TEMA = { cristal: "Cristal", oscuro: "Oscuro", claro: "Claro" };
const temaAct = () => TEMAS.find(t => document.documentElement.classList.contains(t)) || "cristal";
function pintarTema() {
  const t = temaAct();
  $("#temaBtn span").textContent = "Tema: " + NOM_TEMA[t];
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", { cristal: "#071a30", oscuro: "#060b13", claro: "#0b1d33" }[t]);
}
$("#temaBtn").onclick = () => {
  const t = TEMAS[(TEMAS.indexOf(temaAct()) + 1) % TEMAS.length],
    h = document.documentElement;
  h.classList.remove(...TEMAS);
  h.classList.add(t);
  try {
    localStorage.setItem("tagsa-tema", t);
  } catch (e) {}
  pintarTema();
  dibujar();
};
pintarTema();
// La entrada con el logo sale una vez por visita
try {
  sessionStorage.setItem("tagsa-intro", "1");
} catch (e) {}
setTimeout(() => $("#intro")?.remove(), 2300);

// ---------- El barco y el avance juntos al abrir ----------
// En compu, la banda del avance va a la par del barco (sin bajar).
// En cel va debajo del barco, en la misma tarjeta, para ver todo junto.
(() => {
  const fig = $("#fig"),
    st = $("section.stats"),
    duo = fig.parentNode.classList.contains("duo") ? fig.parentNode : document.createElement("div"),
    mq = matchMedia("(min-width: 1180px)");
  duo.className = duo.className || "duo";
  const ubicar = () => {
    if (fig.parentNode !== duo) {
      fig.before(duo);
      duo.append(fig, st);
    }
    duo.classList.toggle("duom", !mq.matches);
    dibujar();
  };
  ubicar();
  mq.addEventListener ? mq.addEventListener("change", ubicar) : mq.addListener(ubicar);
})();
