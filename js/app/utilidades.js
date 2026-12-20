/* utilidades.js · Descarga de buque TAGSA
   Utilidades: formatos de números y horas (Guatemala), textos y regiones.
   Se carga en el orden de index.html; todos comparten el mismo alcance global. */
// ---------- Utilidades ----------
const $ = s => document.querySelector(s);
const esc = v =>
  String(v ?? "").replace(
    /[&<>"']/g,
    c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]
  );
const nf = new Intl.NumberFormat("es-GT", { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat("es-GT", { maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat("es-GT", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); // TM por piloto, como el arrastre
// TM con el dato exacto (sin redondear): 379.25, 179.07, 680.00
const ntm = new Intl.NumberFormat("es-GT", { minimumFractionDigits: 2, maximumFractionDigits: 3 });
const num = v => {
  if (typeof v === "number") return isFinite(v) ? v : 0;
  let t = String(v ?? "").replace(/[^\d.,-]/g, "");
  if (/,\d{3}(\D|$)/.test(t) || (t.includes(",") && t.includes("."))) t = t.replace(/,/g, "");
  else t = t.replace(",", ".");
  const n = parseFloat(t);
  return isFinite(n) ? n : 0;
};
// Nombre propio: "JOSE DAVID ARRIAZA" → "Jose David Arriaza"
const titulo = s =>
  String(s || "")
    .toLowerCase()
    .replace(/(^|[\s-])([a-záéíóúñü])/g, (m, a, b) => a + b.toUpperCase());
const pad = n => String(n).padStart(2, "0");
const fechaLocal = d =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
// Todas las horas se muestran en hora de Guatemala, en 24 h con a. m. / p. m. (05:21 a. m., 13:00 p. m.)
const ZONA = "America/Guatemala";
const fmtHora = new Intl.DateTimeFormat("es-GT", {
  timeZone: ZONA,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const fmtDia = new Intl.DateTimeFormat("es-GT", {
  timeZone: ZONA,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
// Mañana: 05:21 a. m. · Tarde: 13:00 p. m., 14:00 p. m.
const ampm = t => (+fmtHora.format(new Date(t)).slice(0, 2) < 12 ? " a. m." : " p. m.");
const hm24 = t => fmtHora.format(new Date(t));
const hm = t => hm24(t) + ampm(t);
const diaHora = t => {
  const dia = fmtDia.format(new Date(t));
  return (dia === fmtDia.format(new Date()) ? "Hoy" : dia.slice(0, 5)) + " " + hm(t);
};
const PALETA = ["#e9b824", "#c79a55", "#8a5530", "#6f9a3c", "#e06a2c", "#8a6bb5", "#2f9dab", "#c24d6a"];
const PAL_TRANS = ["#2f86de", "#f28a2a", "#46b07a", "#b07ae0", "#c9a21c", "#e05a6a", "#2aa5b8", "#6b7785"];
const uid = () => Math.random().toString(36).slice(2, 9);
const norm = s =>
  String(s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]/g, "");
// ---------- Regiones: cada plan guarda sus propios datos ----------
const REGIONES = {
  pacifico: {
    id: "pacifico",
    nombre: "Plan Pacífico",
    puerto: "Puerto Quetzal",
    clave: "tagsa-buque-estado",
    archivo: "data/estado.json",
  },
  atlantico: {
    id: "atlantico",
    nombre: "Plan Atlántico",
    puerto: "Santo Tomás de Castilla",
    clave: "tagsa-buque-estado-atlantico",
    archivo: "data/estado-atlantico.json",
  },
};
const CON_REGIONES = false; // poner en true para mostrar Plan Pacífico / Plan Atlántico
const REG = !CON_REGIONES
  ? REGIONES.pacifico
  : (() => {
      const q = (location.search.match(/[?&]region=(\w+)/) || [])[1];
      if (q && REGIONES[q]) return REGIONES[q];
      let u = null;
      try {
        u = localStorage.getItem("tagsa-region");
      } catch (e) {}
      return REGIONES[u] || REGIONES.pacifico;
    })();
try {
  localStorage.setItem("tagsa-region", REG.id);
} catch (e) {}
const CLAVE = REG.clave;
// Animación de entrada de las gráficas: solo al abrir una pestaña (no en cada actualización)
let animT = 0;
function animar() {
  document.body.classList.remove("anim");
  void document.body.offsetWidth;
  document.body.classList.add("anim");
  clearTimeout(animT);
  animT = setTimeout(() => document.body.classList.remove("anim"), 1500);
  // y las cifras de la pestaña abierta suben de 0 a su valor
  setTimeout(() => {
    if (typeof animarCifras !== "function") return;
    animarCifras(
      [...document.querySelectorAll("main .exk b, main .rkf > strong, main .exi b")].filter(el => el.offsetParent)
    );
  }, 30);
}

// Hora del último viaje del arrastre anterior: las alertas de unidades fuera solo muestran las nuevas desde ahí
function previoArrastre(nuevos) {
  const ult = l => Math.max(0, ...(l || []).filter(v => v.tm > 0).map(v => v.hora || 0));
  const antes = ult(S.viajes),
    ahora = ult(nuevos);
  return ahora > antes ? antes : (S.arrastre && S.arrastre.previo) || 0;
}
