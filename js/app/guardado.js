/* guardado.js · Descarga de buque TAGSA
   Guardado en el equipo y Compartir en vivo por GitHub (data/estado.json).
   Se carga en el orden de index.html; todos comparten el mismo alcance global. */
// ---------- Guardar ----------
let ultimaFoto = 0;
function foto() {
  historial.push(JSON.stringify(S));
  if (historial.length > 30) historial.shift();
}
function guardarLocal() {
  S.t = Date.now();
  try {
    localStorage.setItem(CLAVE, JSON.stringify(S));
  } catch (e) {}
}
function cambio(todo, suave) {
  if (!datosOk) {
    toast("Todavía no cargan los datos del buque: no se guardó nada");
    return;
  }
  if (!suave || Date.now() - ultimaFoto > 4000) {
    foto();
    ultimaFoto = Date.now();
  }
  S.muestra = false;
  guardarLocal();
  render(todo);
  programarGuardado();
}
// ---------- Compartir con todos (se publica en GitHub y el link lo lee) ----------
const GH = {
  api: "https://api.github.com/repos/willyenriquez450-cyber/buque-descarga/contents/" + REG.archivo,
  rama: "main",
};
const ghTok = () => {
  try {
    return localStorage.getItem("tagsa-gh-token") || "";
  } catch (e) {
    return "";
  }
};
const b64 = str => {
  const by = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < by.length; i += 0x8000) bin += String.fromCharCode.apply(null, by.subarray(i, i + 0x8000));
  return btoa(bin);
};
function ghEstado(m) {
  const e = $("#ghEst");
  if (e) e.textContent = m;
}
// Junta lo de este equipo con lo que otro publicó mientras tanto, buque por buque y campo por campo:
// lo que este equipo no tocó se toma de lo publicado; lo que sí cambió aquí se queda.
// Así un cel con datos viejos no borra lo que otro ya guardó (por ejemplo "buque terminado").
function fusionar(base, mio, suyo) {
  const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const esObj = x => x && typeof x === "object" && !Array.isArray(x);
  const m3 = (b, m, t) => {
    if (igual(m, b)) return t;
    if (esObj(m) && esObj(t) && esObj(b)) {
      const o = {};
      for (const k of new Set([...Object.keys(m), ...Object.keys(t), ...Object.keys(b)])) {
        const v = m3(b[k], m[k], t[k]);
        if (v !== undefined) o[k] = v;
      }
      return o;
    }
    return m;
  };
  const porId = s => {
    const r = new Map();
    for (const x of [s, ...(s.otros || [])]) if (x && x.buque && x.buque.id) r.set(x.buque.id, soloBuque(x));
    return r;
  };
  const B = porId(base),
    M = porId(mio),
    T = porId(suyo),
    ids = [...new Set([...T.keys(), ...M.keys()])],
    res = new Map();
  for (const id of ids) {
    const v = m3(B.get(id), M.get(id), T.get(id));
    if (v && v.buque) res.set(id, v);
  }
  const frente = res.has(mio.buque.id) ? mio.buque.id : ids.find(id => res.has(id));
  const S2 = pasarComun(
    { v: mio.v, t: mio.t, editado: mio.editado, historial: m3(base.historial, mio.historial, suyo.historial) || [] },
    completarBuque(res.get(frente))
  );
  S2.otros = [...res.keys()].filter(id => id !== frente).map(id => completarBuque(res.get(id)));
  return S2;
}
const deB64 = c =>
  new TextDecoder().decode(Uint8Array.from(atob(String(c).replace(/\s/g, "")), ch => ch.charCodeAt(0)));
async function guardarEnGitHub() {
  const tok = ghTok();
  if (!tok || !datosOk) return; // nunca se publica el buque de ejemplo encima de los datos reales
  estado("Publicando…", true);
  ghEstado("Publicando…");
  const h = { Authorization: "Bearer " + tok, Accept: "application/vnd.github+json" };
  try {
    let sha;
    const g = await fetch(GH.api + "?ref=" + GH.rama + "&t=" + Date.now(), { headers: h, cache: "no-store" });
    if (g.ok) {
      const meta = await g.json();
      sha = meta.sha;
      // Si alguien publicó después de lo que este equipo tenía, se junta antes de subir
      try {
        const base = baseComp && JSON.parse(baseComp),
          suyo = meta.content ? JSON.parse(deB64(meta.content)) : null;
        if (base && suyo && suyo.buque && (suyo.t || 0) !== (base.t || 0)) {
          const t = S.t,
            ed = S.editado;
          S = fusionar(base, S, suyo);
          S.t = t;
          S.editado = ed;
          aplicarArrastre();
          render(true);
        }
      } catch (e) {}
    } else if (g.status !== 404) throw g.status;
    const datos = JSON.stringify(S);
    const r = await fetch(GH.api, {
      method: "PUT",
      headers: h,
      body: JSON.stringify({
        message: "Datos del buque " + new Date().toLocaleString("es-GT", { timeZone: ZONA }),
        content: b64(datos),
        branch: GH.rama,
        ...(sha ? { sha } : {}),
      }),
    });
    if (!r.ok) throw r.status;
    ultimoCompartido = Math.max(ultimoCompartido, S.t || 0);
    baseComp = datos;
    sinPublicar = false;
    estado("Compartido " + hm(Date.now()));
    ghEstado("Encendido · último envío " + hm(Date.now()) + " (los demás lo ven en 1 a 2 min)");
  } catch (c) {
    if (c === 401 || c === 403) {
      estado("Llave no válida", true);
      ghEstado("La llave no sirve o no tiene permiso de Contents. Revisa los pasos.");
    } else if (c === 409) {
      clearTimeout(timer);
      timer = setTimeout(guardarEnGitHub, 3000);
    } else {
      estado("Sin internet, reintentando", true);
      ghEstado("No se pudo publicar, reintento en 20 s");
      clearTimeout(timer);
      timer = setTimeout(guardarEnGitHub, 20000);
    }
  }
}
$("#ghOn").onclick = () => {
  const v = $("#ghTok").value.trim();
  if (!v && !ghTok()) {
    toast("Pega primero tu llave de GitHub.");
    return;
  }
  if (v)
    try {
      localStorage.setItem("tagsa-gh-token", v);
    } catch (e) {}
  $("#ghTok").value = "";
  $("#ghTok").placeholder = "Llave guardada en este equipo";
  toast("Compartir encendido. Publicando…");
  marcaComp();
  guardarEnGitHub();
};
$("#ghOff").onclick = () => {
  try {
    localStorage.removeItem("tagsa-gh-token");
  } catch (e) {}
  $("#ghTok").placeholder = "Pega aquí tu llave de GitHub (github_pat_…)";
  ghEstado("Apagado");
  estado("Guardado en este equipo");
  toast("Compartir apagado en este equipo.");
  marcaComp();
};
$("#comp").onclick = () => {
  const d = $("#dlgComp");
  if (d.showModal) d.showModal();
  else d.setAttribute("open", "");
};
$("#noCompB").onclick = () => $("#comp").click();
const marcaComp = () => {
  $("#comp").classList.toggle("on", !!ghTok());
  // Con la llave puesta, el botón dice que ya comparte solo
  $("#comp").textContent = ghTok() ? "✓ Compartiendo" : "Compartir";
};
if (ghTok()) {
  $("#ghTok").placeholder = "Llave guardada en este equipo";
  ghEstado("Encendido");
}
marcaComp();

function programarGuardado() {
  S.t = S.editado = Date.now(); // misma hora: lo recibido de otros nunca parece "editado aquí"
  try {
    localStorage.setItem(CLAVE, JSON.stringify(S));
  } catch (e) {}
  if (ghTok()) {
    sinPublicar = true;
    estado("Sin publicar…", true);
    clearTimeout(timer);
    timer = setTimeout(guardarEnGitHub, 3000);
    return;
  }
  if (!art || soloLectura) {
    estado("Guardado solo en este equipo (sin llave de Compartir)", true);
    return;
  }
  estado("Sin guardar…", true);
  clearTimeout(timer);
  timer = setTimeout(guardarEnLinea, 2500);
}
async function guardarEnLinea() {
  if (!art || soloLectura) return;
  estado("Guardando…", true);
  try {
    await art.publish({ [REG.archivo]: { content: JSON.stringify(S), contentType: "application/json" } });
    estado("Guardado");
  } catch (e) {
    const c = e && e.code;
    if (["not_writer", "not_granted", "capability_disabled", "not_declared"].includes(c)) {
      soloLectura = true;
      estado("Guardado en este equipo");
    } else if (c === "conflict") estado("Actualizando…");
    else {
      estado("No se pudo guardar, reintentando", true);
      timer = setTimeout(guardarEnLinea, 8000);
    }
  }
}
