/* estado.js · Descarga de buque TAGSA
   Estado de la página (S), avisos y datos generales del buque.
   Se carga en el orden de index.html; todos comparten el mismo alcance global. */
// ---------- Estado de la página ----------
let S = ejemplo();
let ultimoCompartido = 0, // hora (t) de los últimos datos compartidos que ya tenemos
  sinPublicar = false; // hay cambios de este equipo esperando a publicarse
let historial = [],
  art = null,
  soloLectura = false,
  timer = null,
  dl = null,
  fechaSel = null,
  bloqueSel = null;

const toast = m => {
  const t = $("#toast");
  t.textContent = m;
  t.classList.add("on");
  clearTimeout(t._h);
  t._h = setTimeout(() => t.classList.remove("on"), 3400);
};
const estado = (m, sucio) => {
  const p = $("#st");
  p.textContent = m;
  p.classList.toggle("dirty", !!sucio);
};
const prod = id => S.productos.find(p => p.id === id) || { nombre: "Sin producto", color: "#777" };
const nBodegas = () => Math.max(1, Math.min(9, Math.round(num(S.buque.bodegas)) || 1));
