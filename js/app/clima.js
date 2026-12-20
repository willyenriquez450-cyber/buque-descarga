/* clima.js · Descarga de buque TAGSA
   Clima real de Puerto Quetzal para la escena del barco: cielo (amanecer, día, atardecer, noche)
   con la salida y puesta del sol de hoy, y lluvia, nubes, neblina o tormenta según el clima actual.
   Fuente: Open-Meteo (pública, sin llave). Se actualiza cada 15 min y se guarda para abrir rápido.
   Se carga en el orden de index.html; todos comparten el mismo alcance global. */
// ---------- Clima de Puerto Quetzal ----------
const PUERTO = { nombre: "Puerto Quetzal", lat: 13.9264, lon: -90.7856 };
const CLAVE_CLIMA = "tagsa-clima";
// Código de clima de la OMM → tipo de cielo de la escena y texto
function tipoClima(c) {
  if (c === 0) return ["despejado", "Despejado"];
  if (c === 1) return ["despejado", "Mayormente despejado"];
  if (c === 2) return ["parcial", "Parcialmente nublado"];
  if (c === 3) return ["nublado", "Nublado"];
  if (c === 45 || c === 48) return ["niebla", "Neblina"];
  if (c >= 51 && c <= 57) return ["llovizna", "Llovizna"];
  if (c === 65 || c === 82) return ["lluvia", "Lluvia fuerte"];
  if ((c >= 61 && c <= 67) || (c >= 80 && c <= 81) || (c >= 71 && c <= 77)) return ["lluvia", "Lluvia"];
  if (c >= 95) return ["tormenta", "Tormenta eléctrica"];
  return ["parcial", "Parcialmente nublado"];
}
// Las horas de Open-Meteo vienen en hora de Guatemala (UTC-6, sin cambio de horario)
const horaGT = s => (s ? new Date(s + ":00-06:00").getTime() : null);
let CLIMA = (() => {
  try {
    const c = JSON.parse(localStorage.getItem(CLAVE_CLIMA) || "null");
    return c && Date.now() - c.leido < 3 * 3600e3 ? c : null; // más de 3 h ya no sirve
  } catch (e) {
    return null;
  }
})();
async function leerClima() {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${PUERTO.lat}&longitude=${PUERTO.lon}` +
    `&current=temperature_2m,weather_code,cloud_cover,wind_speed_10m,precipitation,is_day` +
    `&daily=sunrise,sunset&timezone=America%2FGuatemala&forecast_days=1`;
  try {
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) throw new Error(r.status);
    const j = await r.json(),
      cur = j.current || {},
      // El modelo a veces dice "llovizna" sin que caiga nada: si no hay lluvia medida, se toma como nublado
      [tipo, texto] =
        cur.weather_code >= 51 && cur.weather_code <= 67 && !(cur.precipitation > 0)
          ? tipoClima(cur.cloud_cover >= 70 ? 3 : 2)
          : tipoClima(cur.weather_code);
    CLIMA = {
      leido: Date.now(),
      tipo,
      texto,
      temp: cur.temperature_2m,
      viento: cur.wind_speed_10m,
      nubes: cur.cloud_cover,
      lluvia: cur.precipitation,
      sale: horaGT(j.daily?.sunrise?.[0]),
      pone: horaGT(j.daily?.sunset?.[0]),
    };
    try {
      localStorage.setItem(CLAVE_CLIMA, JSON.stringify(CLIMA));
    } catch (e) {}
  } catch (e) {
    // Sin internet o sin respuesta: se queda el último clima guardado, o solo la hora
  }
  pintarClima();
  if (typeof dibujar === "function") dibujar();
}
// Etiqueta sobre la escena: lugar, hora de Guatemala y clima
function pintarClima() {
  const el = $("#clima");
  if (!el) return;
  const c = CLIMA,
    partes = [`<b>${esc(PUERTO.nombre)}</b>`, `<span>${esc(hm(Date.now()))}</span>`];
  if (c) {
    partes.push(`<span>${esc(nf.format(c.temp))} °C · ${esc(c.texto)}</span>`);
    if (c.viento != null) partes.push(`<span class="cv">viento ${esc(nf.format(c.viento))} km/h</span>`);
  }
  el.innerHTML = partes.join("");
  el.dataset.tipo = c ? c.tipo : "";
}
pintarClima();
leerClima();
setInterval(leerClima, 15 * 60e3);
setInterval(pintarClima, 30e3);
