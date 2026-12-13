/* avisos.js · Descarga de buque TAGSA
   Alertas al cel: cuando aparece una alerta roja (unidades fuera de la operación, peso sin cerrar
   por mucho tiempo, o el ritmo no alcanza para la meta) sale una notificación con vibración.
   Funciona con la página abierta o en segundo plano. En iPhone hay que agregarla a la pantalla
   de inicio y abrirla desde el ícono. Cada alerta se avisa una vez (se repite si cambia).
   Se carga en el orden de index.html; todos comparten el mismo alcance global. */
// ---------- Alertas al cel ----------
const CLAVE_AVISOS = "tagsa-avisos",
  CLAVE_AVISADOS = "tagsa-avisados";
const avisosOn = () => {
  try {
    return (
      localStorage.getItem(CLAVE_AVISOS) === "1" && "Notification" in window && Notification.permission === "granted"
    );
  } catch (e) {
    return false;
  }
};
const esIOS = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const enPantallaInicio = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
let regSW = null;
if ("serviceWorker" in navigator && location.protocol === "https:")
  navigator.serviceWorker
    .register("sw.js")
    .then(r => (regSW = r))
    .catch(() => {});
async function notificar(titulo, cuerpo, tag) {
  const op = {
    body: cuerpo,
    tag,
    icon: "img/icono-192.png",
    badge: "img/icono-192.png",
    vibrate: [300, 120, 300],
    renotify: true,
  };
  try {
    const r = regSW || (navigator.serviceWorker && (await navigator.serviceWorker.getRegistration()));
    if (r && r.showNotification) return void (await r.showNotification(titulo, op));
  } catch (e) {}
  try {
    new Notification(titulo, op);
  } catch (e) {}
  try {
    navigator.vibrate && navigator.vibrate([300, 120, 300]);
  } catch (e) {}
}
// Se llama cada vez que se arman las alertas (paneles.js). Solo las rojas van al cel.
function avisarAlCel(alertas) {
  pintarBotonAvisos();
  if (!avisosOn() || S.muestra) return;
  let ya = {};
  try {
    ya = JSON.parse(localStorage.getItem(CLAVE_AVISADOS) || "{}");
  } catch (e) {}
  const ahora = Date.now();
  for (const k of Object.keys(ya)) if (ahora - ya[k] > 12 * 3600e3) delete ya[k];
  for (const [nivel, titulo, detalle] of alertas) {
    if (nivel !== "r") continue;
    const clave = (S.buque.nombre || "") + "|" + titulo;
    if (ya[clave]) continue;
    ya[clave] = ahora;
    notificar(
      `⚠ ${titulo}`,
      `${S.buque.nombre ? S.buque.nombre + " · " : ""}${String(detalle).replace(/\.+$/, ".")}`,
      clave.slice(0, 60)
    );
  }
  try {
    localStorage.setItem(CLAVE_AVISADOS, JSON.stringify(ya));
  } catch (e) {}
}
function pintarBotonAvisos() {
  const b = $("#avisoBtn");
  if (!b) return;
  const on = avisosOn();
  b.classList.toggle("on", on);
  b.querySelector("span").textContent = on ? "Alertas al cel encendidas" : "Activar alertas al cel";
}
async function activarAvisos() {
  if (avisosOn()) {
    try {
      localStorage.setItem(CLAVE_AVISOS, "0");
    } catch (e) {}
    pintarBotonAvisos();
    toast("Alertas al cel apagadas en este equipo.");
    return;
  }
  if (!("Notification" in window)) {
    const d = $("#dlgAvisos");
    if (d.showModal) d.showModal();
    else d.setAttribute("open", "");
    return;
  }
  const p = await Notification.requestPermission();
  if (p !== "granted") {
    toast("El cel no dio permiso. Actívalo en Ajustes > Notificaciones del navegador.");
    return;
  }
  try {
    localStorage.setItem(CLAVE_AVISOS, "1");
    // Lo que ya está en alerta se avisa una vez; después, solo lo nuevo
    localStorage.setItem(CLAVE_AVISADOS, "{}");
  } catch (e) {}
  pintarBotonAvisos();
  notificar(
    "Alertas al cel encendidas",
    "Te aviso cuando una unidad salga de la operación o el ritmo no alcance para la meta.",
    "tagsa-prueba"
  );
  render(false);
}
document.addEventListener("click", e => {
  if (e.target.closest("#avisoBtn")) activarAvisos();
});
