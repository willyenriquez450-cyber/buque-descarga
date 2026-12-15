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
// Llave que llega por el código QR de otro equipo (link con #llave=…): se guarda aquí y se borra del link
(() => {
  const m = location.hash.match(/(^#|&)llave=([^&]+)/);
  if (!m) return;
  let v = "";
  try {
    v = decodeURIComponent(m[2]).trim();
  } catch (e) {}
  const resto = location.hash.replace(m[0], m[1] === "#" ? "#" : "").replace(/^#&/, "#");
  history.replaceState(null, "", location.pathname + location.search + (resto === "#" ? "" : resto));
  if (!/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(v)) {
    setTimeout(() => toast("El código no trae una llave válida."), 800);
    return;
  }
  try {
    localStorage.setItem("tagsa-gh-token", v);
    // Este equipo empieza con lo compartido, para no publicar encima una copia vieja que tenía guardada
    localStorage.removeItem(CLAVE);
  } catch (e) {}
  setTimeout(() => toast("Llave guardada en este equipo. Compartir encendido."), 800);
})();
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
async function guardarEnGitHub() {
  const tok = ghTok();
  if (!tok) return;
  estado("Publicando…", true);
  ghEstado("Publicando…");
  const h = { Authorization: "Bearer " + tok, Accept: "application/vnd.github+json" };
  try {
    let sha;
    const g = await fetch(GH.api + "?ref=" + GH.rama + "&t=" + Date.now(), { headers: h, cache: "no-store" });
    if (g.ok) sha = (await g.json()).sha;
    else if (g.status !== 404) throw g.status;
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
// Pasar la llave a otro equipo (iPhone o compu) con un código QR, sin escribirla
let qrLib;
const cargarQR = () =>
  qrLib ||
  (qrLib = new Promise((ok, mal) => {
    const s = document.createElement("script");
    s.src = "js/qrcode.js?v=" + (document.querySelector('meta[name="version"]')?.content || "");
    s.onload = () => ok(window.qrcode);
    s.onerror = () => {
      qrLib = null;
      mal();
    };
    document.head.appendChild(s);
  }));
const ocultarQR = () => {
  $("#ghQRc").hidden = true;
  $("#ghQRc .qr").innerHTML = "";
  $("#ghQR").textContent = "Pasar la llave a otro equipo";
};
$("#ghQR").onclick = async () => {
  const tok = ghTok();
  if (!tok) {
    toast("Primero enciende Compartir con tu llave en este equipo.");
    return;
  }
  if (!$("#ghQRc").hidden) return ocultarQR();
  try {
    const qrcode = await cargarQR();
    const q = qrcode(0, "M");
    q.addData(location.origin + location.pathname + "#llave=" + encodeURIComponent(tok));
    q.make();
    $("#ghQRc .qr").innerHTML = q.createSvgTag(5, 4);
    $("#ghQRc").hidden = false;
    $("#ghQR").textContent = "Ocultar código";
  } catch (e) {
    toast("No se pudo mostrar el código. Revisa el internet.");
  }
};
$("#dlgComp").addEventListener("close", ocultarQR);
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
  $("#ghQR").hidden = !ghTok();
  if (!ghTok()) ocultarQR();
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
