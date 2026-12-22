/* inicio.js · Descarga de buque TAGSA
   Inicio: carga los datos (GitHub o este equipo), en vivo cada 8 s y versión nueva.
   Se carga en el orden de index.html; todos comparten el mismo alcance global. */
// ---------- Inicio ----------
aplicarArrastre();
const obs = new ResizeObserver(() => dibujar());
obs.observe($("#fig"));
setInterval(() => render(false), 60000);
render(true);
estado("Guardado en este equipo");
(async () => {
  let enLinea = null,
    local = null;
  const leer = async () => {
    try {
      const r = await fetch(REG.archivo + "?t=" + Date.now(), { cache: "no-store" });
      if (r.ok) return await r.json();
    } catch (e) {}
    return null;
  };
  const leerGitHub = async () => {
    try {
      const h = { Accept: "application/vnd.github.raw+json" };
      if (ghTok()) h.Authorization = "Bearer " + ghTok();
      const r = await fetch(GH.api + "?ref=" + GH.rama + "&t=" + Date.now(), { headers: h, cache: "no-store" });
      if (r.ok) return await r.json();
    } catch (e) {}
    return null;
  };
  enLinea = (await leerGitHub()) || (await leer());
  try {
    local = JSON.parse(localStorage.getItem(CLAVE) || "null");
  } catch (e) {}
  const valido = x => x && x.buque && x.v >= 2;
  let pendiente = false;
  if (valido(enLinea)) S = enLinea;
  // Quien solo mira (sin llave) ve siempre lo compartido; quien publica usa lo más nuevo
  const tCompartido = valido(enLinea) ? enLinea.t || 0 : 0;
  const localNuevo = valido(local) && (!valido(enLinea) || (local.editado || 0) > tCompartido); // solo si aquí se editó después de lo compartido
  if (localNuevo) {
    S = local;
    pendiente = valido(enLinea) || !!window.claude || !!ghTok();
  }
  const listos = ok => {
    datosOk = ok;
    document.body.classList.toggle("cargando", !ok);
    $("#sinDatos").hidden = ok;
  };
  listos(!!(valido(enLinea) || valido(local)));
  if (valido(enLinea) && !localNuevo)
    estado((ghTok() ? "Compartido · " : "Datos compartidos · ") + hm(enLinea.t || Date.now()));
  else if (localNuevo && valido(enLinea) && !ghTok())
    estado("Guardado solo en este equipo (sin llave de Compartir)", true);
  // En vivo: cada 8 s (y al volver a la pestaña) se revisa si hay datos compartidos más nuevos.
  // Se toman si no hay cambios tuyos esperando a publicarse.
  ultimoCompartido = valido(enLinea) ? enLinea.t || 0 : 0;
  // Se lee directo de GitHub (al instante después de publicar). Con ETag: si no cambió,
  // GitHub contesta 304 y no gasta el límite de consultas. Si falla, se lee la copia de la página.
  // Quien solo mira (sin llave) tiene 60 consultas por hora a GitHub (compartidas por todos los equipos
  // de la misma red). Se reparte lo que queda hasta que se renueva el límite: con un solo equipo
  // consulta GitHub como cada minuto; con varios en la misma oficina, menos seguido.
  // Entre medio lee la copia publicada de la página (sin límite). Así el link sirve para todos.
  let etag = "",
    ultimaApi = Date.now(),
    apiBloqueada = 0,
    espera = 60e3;
  const medirLimite = r => {
    const quedan = +r.headers.get("X-RateLimit-Remaining"),
      reset = +r.headers.get("X-RateLimit-Reset") * 1000;
    if (!isFinite(quedan) || !reset || r.headers.get("X-RateLimit-Remaining") == null) return;
    // se guardan 5 consultas para quien abra el link desde cero
    espera =
      quedan <= 5
        ? Math.max(60e3, reset - Date.now())
        : Math.min(300e3, Math.max(30e3, (reset - Date.now()) / (quedan - 5)));
  };
  const leerVivo = async () => {
    if (!ghTok() && (Date.now() - ultimaApi < espera || Date.now() < apiBloqueada)) return await leer();
    ultimaApi = Date.now();
    try {
      const h = { Accept: "application/vnd.github.raw+json" };
      if (etag) h["If-None-Match"] = etag;
      if (ghTok()) h.Authorization = "Bearer " + ghTok();
      const r = await fetch(GH.api + "?ref=" + GH.rama, { headers: h, cache: "no-store" });
      medirLimite(r);
      if (r.status === 304) return null;
      if (r.status === 403 || r.status === 429)
        apiBloqueada = (+r.headers.get("X-RateLimit-Reset") || 0) * 1000 || Date.now() + 15 * 60e3;
      if (r.ok) {
        etag = r.headers.get("ETag") || "";
        return await r.json();
      }
    } catch (e) {}
    return await leer();
  };
  const revisarCompartido = async () => {
    if ((sinPublicar && datosOk) || (document.hidden && !avisosOn())) return; // con alertas al cel, sigue revisando en segundo plano
    const n = await leerVivo();
    if (!valido(n) || (datosOk && ((n.t || 0) <= ultimoCompartido || sinPublicar))) return;
    if (!datosOk) {
      sinPublicar = false;
      listos(true);
    }
    ultimoCompartido = n.t || 0;
    S = n;
    aplicarSeleccion();
    S.historial = S.historial || [];
    S.viajes = S.viajes || [];
    S.buque.capBodegas = S.buque.capBodegas || [];
    if (S.arrastre && S.arrastre.actualizado) corregirHoras(S.viajes, S.arrastre.actualizado);
    aplicarArrastre();
    baseComp = JSON.stringify(S);
    fechaSel = null;
    bloqueSel = null;
    try {
      localStorage.setItem(CLAVE, JSON.stringify(S));
    } catch (e) {}
    render(true);
    estado((ghTok() ? "Compartido · " : "Datos compartidos · ") + hm(n.t));
    toast("Datos actualizados");
  };
  setInterval(revisarCompartido, 8000);
  $("#sinDatosB").addEventListener("click", () => location.reload());
  // Versión nueva de la página: se recarga sola (mismo link de siempre, sin cambiar nada)
  const miVersion = document.querySelector('meta[name="version"]')?.content || "";
  const revisarVersion = async () => {
    if (sinPublicar || !miVersion || miVersion === "0") return;
    try {
      const r = await fetch("version.json?t=" + Date.now(), { cache: "no-store" });
      if (!r.ok) return;
      const { v } = await r.json();
      if (v && String(v) !== miVersion) location.replace(location.pathname + "?v=" + v + location.hash);
    } catch (e) {}
  };
  setInterval(revisarVersion, 60000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      revisarCompartido();
      revisarVersion();
    }
  });
  aplicarSeleccion(); // cada equipo sigue en el buque que tenía abierto
  if (pendiente && ghTok()) programarGuardado();
  S.historial = S.historial || [];
  S.viajes = S.viajes || [];
  S.arrastre = S.arrastre || { actualizado: Date.now(), conCircuito: false };
  S.buque.capBodegas = S.buque.capBodegas || [];
  // Arrastres guardados con hora UTC: se corrigen al abrir
  if (S.arrastre.actualizado && corregirHoras(S.viajes, S.arrastre.actualizado)) {
    guardarLocal();
    if (ghTok()) programarGuardado();
  }
  aplicarArrastre(); // recalcula proveedores y transportes con los datos cargados
  fechaSel = null; // la fecha y el bloque se toman de los datos cargados, no de los de ejemplo
  bloqueSel = null;
  render(true);
  if (valido(enLinea) && !localNuevo) baseComp = JSON.stringify(S);
  if (window.claude && typeof window.claude.use === "function") {
    try {
      dl = await window.claude.use("downloads");
    } catch (e) {}
    try {
      art = await window.claude.use("artifact");
    } catch (e) {}
    if (art) {
      if (pendiente) programarGuardado();
      else estado("Guardado");
    }
  }
})();
