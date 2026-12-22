/* estado.js · Descarga de buque TAGSA
   Estado de la página (S), avisos y datos generales del buque.
   Se carga en el orden de index.html; todos comparten el mismo alcance global. */
// ---------- Estado de la página ----------
let S = ejemplo();
// Hasta que lleguen los datos reales (compartidos o de este equipo) no se muestra ni se guarda el buque de ejemplo
let datosOk = false;
// Copia de los datos compartidos tal como los tenía este equipo la última vez (para no pisar lo que otros cambiaron)
let baseComp = null;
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
  avisoCompartir(m);
};
// Aviso grande en rojo cuando lo que se pegó en este equipo NO les llegó a los demás
function avisoCompartir(m) {
  const box = $("#noComp");
  if (!box) return;
  const casos = [
    [
      /^Guardado solo en este equipo/,
      "Lo que pegaste NO se ha compartido",
      "Los demás siguen viendo los datos anteriores. Este equipo no tiene la llave de Compartir: tocá el botón y pegá tu llave una sola vez.",
      "Compartir ahora",
    ],
    [
      /^Llave no válida/,
      "No se pudo compartir: la llave no sirve",
      "Los demás siguen viendo los datos anteriores. Revisá la llave en Compartir (que tenga permiso de Contents).",
      "Revisar llave",
    ],
    [
      /^Sin internet/,
      "Sin internet: lo nuevo todavía no se ha compartido",
      "Se publica solo en cuanto vuelva la señal. No cierres la página.",
      "",
    ],
  ];
  const c = casos.find(x => x[0].test(m));
  box.hidden = !c;
  if (!c) return;
  $("#noCompT").textContent = c[1];
  $("#noCompS").textContent = c[2];
  $("#noCompB").textContent = c[3];
  $("#noCompB").hidden = !c[3];
}
const prod = id => S.productos.find(p => p.id === id) || { nombre: "Sin producto", color: "#777" };
const nBodegas = () => Math.max(1, Math.min(9, Math.round(num(S.buque.bodegas)) || 1));
