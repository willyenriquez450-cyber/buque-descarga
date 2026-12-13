/* ejemplo.js · Descarga de buque TAGSA
   Datos de ejemplo para cuando todavía no hay buque cargado.
   Se carga en el orden de index.html; todos comparten el mismo alcance global. */
// ---------- Datos de ejemplo ----------
function ejemplo(reg = REG) {
  const atl = reg.id === "atlantico";
  const inicio = new Date(Date.now() - 26 * 3600e3);
  inicio.setMinutes(0, 0, 0);
  const S = {
    v: 2,
    muestra: true,
    buque: atl
      ? {
          nombre: "MV Atlantic Pearl",
          viaje: "V-031",
          muelle: "Santo Tomás · Muelle 2",
          total: 28000,
          bodegas: 5,
          capBodegas: [],
          inicio: fechaLocal(inicio),
        }
      : {
          nombre: "MV Ocean Grace",
          viaje: "V-024",
          muelle: "Puerto Quetzal · Muelle 3",
          total: 35000,
          bodegas: 5,
          capBodegas: [],
          inicio: fechaLocal(inicio),
        },
    productos: [
      { id: "p1", nombre: "Maíz amarillo", color: "#e9b824" },
      { id: "p2", nombre: "Soya", color: "#c79a55" },
      { id: "p3", nombre: "DDGS", color: "#8a5530" },
    ],
    proveedores: [
      {
        id: "a1",
        nombre: "Granos del Norte",
        prod: "p1",
        bodega: 1,
        asignado: 0,
        descargado: 0,
        despachadas: 0,
        circuito: 6,
      },
      {
        id: "a2",
        nombre: "Avícola La Ceiba",
        prod: "p1",
        bodega: 2,
        asignado: 0,
        descargado: 0,
        despachadas: 0,
        circuito: 5,
      },
      {
        id: "a3",
        nombre: "Molinos del Centro",
        prod: "p2",
        bodega: 3,
        asignado: 0,
        descargado: 0,
        despachadas: 0,
        circuito: 7,
      },
      {
        id: "a4",
        nombre: "Pecuaria El Sauce",
        prod: "p2",
        bodega: 4,
        asignado: 0,
        descargado: 0,
        despachadas: 0,
        circuito: 3,
      },
      {
        id: "a5",
        nombre: "Nutrimix",
        prod: "p3",
        bodega: 5,
        asignado: 0,
        descargado: 0,
        despachadas: 0,
        circuito: 2,
      },
    ],
    viajes: [],
    arrastre: { actualizado: Date.now(), conCircuito: true },
  };
  if (atl) {
    S.proveedores[0].nombre = "Harinas de Oriente";
    S.proveedores[1].nombre = "Avícola Izabal";
    S.proveedores[3].nombre = "Concentrados del Motagua";
  }
  let seed = atl ? 29 : 11;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const trans = atl
    ? ["Transportes TAGSA", "Fletes del Caribe", "Transportes Izabal"]
    : ["Transportes TAGSA", "Fletes del Pacífico", "Transportes Ixchel", "Carga Pesada Quetzal"];
  const plan = atl
    ? [
        [0, 160, 0],
        [1, 90, 4],
        [2, 70, 8],
        [3, 25, 16],
        [4, 0, 26],
      ]
    : [
        [0, 230, 0],
        [1, 130, 6],
        [2, 170, 3],
        [3, 30, 18],
        [4, 0, 26],
      ]; // proveedor, viajes, hora en que empieza
  let boleta = 10001;
  for (const [pi, cant, desde] of plan) {
    const p = S.proveedores[pi];
    for (let i = 0; i < cant; i++) {
      const t = inicio.getTime() + (desde + ((26 - desde) * (i + r() * 0.8)) / cant) * 3600e3;
      const ti = Math.floor(r() * trans.length);
      S.viajes.push({
        boleta: String(boleta++),
        hora: Math.min(t, Date.now() - 6e4),
        transporte: trans[ti],
        placa: `C-${ti + 1}${pad(Math.floor(r() * 26))}BCD`,
        proveedor: p.nombre,
        producto: S.productos.find(x => x.id === p.prod).nombre,
        bodega: p.bodega,
        tm: Math.round((28 + r() * 6) * 100) / 100,
      });
    }
  }
  S.viajes.sort((a, b) => a.hora - b.hora);
  // Algunas unidades adentro que todavía no cierran peso
  {
    const ultP = {};
    for (const v of S.viajes) ultP[v.placa] = v;
    const cand = Object.values(ultP).filter(v => Date.now() - v.hora > 50 * 6e4 && Date.now() - v.hora < 3 * 3600e3);
    cand.slice(0, 5).forEach((v, i) =>
      S.viajes.push({
        boleta: String(boleta++),
        entrada: Date.now() - (15 + i * 17) * 6e4,
        hora: null,
        sinPeso: true,
        transporte: v.transporte,
        placa: v.placa,
        proveedor: v.proveedor,
        producto: v.producto,
        bodega: v.bodega,
        tm: 0,
      })
    );
  }
  // Listados de pilotos de ejemplo (uno por transporte)
  const nom = [
      "Juan",
      "Carlos",
      "Luis",
      "José",
      "Mario",
      "Pedro",
      "Edgar",
      "Byron",
      "Selvin",
      "Marvin",
      "Óscar",
      "Erick",
    ],
    ape = [
      "López",
      "García",
      "Pérez",
      "Morales",
      "Ramírez",
      "Hernández",
      "Cifuentes",
      "Ajú",
      "Chávez",
      "Orellana",
      "Barrios",
      "Tzul",
    ];
  S.transportes = trans.map((t, ti) => ({
    id: "t" + ti,
    nombre: t,
    archivo: "ejemplo.xlsx",
    fecha: Date.now(),
    pilotos: [...new Set(S.viajes.filter(v => v.transporte === t).map(v => v.placa))].map(pl => ({
      piloto: `${nom[Math.floor(r() * nom.length)]} ${ape[Math.floor(r() * ape.length)]}`,
      placa: pl,
      licencia: "A-" + (100000 + Math.floor(r() * 899999)),
      telefono: "",
    })),
  }));
  for (const v of S.viajes) {
    const t = S.transportes.find(x => x.nombre === v.transporte);
    const pl = t && t.pilotos.find(x => x.placa === v.placa);
    if (pl) v.piloto = pl.piloto;
  }
  // Historial de ejemplo: buques ya terminados
  const hist = atl
    ? [
        ["MV Caribbean Star", "V-029", 26500, 41, 18],
        ["MV Izabal Trader", "V-027", 31000, 50, 34],
        ["MV Golfo Dulce", "V-025", 24800, 44, 55],
      ]
    : [
        ["MV Pacific Dawn", "V-023", 33200, 46, 9],
        ["MV Santa Lucía", "V-022", 36800, 58, 24],
        ["MV Nordic Grain", "V-021", 30500, 44, 41],
        ["MV Ocean Pride", "V-020", 34100, 53, 60],
      ];
  S.historial = hist.map(([nombre, viaje, tm, horas, dias], i) => {
    const fin = Date.now() - dias * 864e5,
      ini = fin - horas * 3600e3,
      n = Math.round(tm / 31);
    const reparto = trans.map((t, j) => ({ t, w: 1 + ((i + j * 3) % 4) * 0.35 })),
      sw = reparto.reduce((a, x) => a + x.w, 0);
    return {
      id: "h" + i,
      ejemplo: true,
      cerrado: fin,
      region: reg.id,
      resumen: {
        nombre,
        viaje,
        muelle: S.buque.muelle,
        total: tm,
        desc: tm,
        viajes: n,
        inicio: ini,
        fin,
        horas,
        ritmo: tm / horas,
        porT: reparto.map(x => ({ t: x.t, n: Math.round((n * x.w) / sw), tm: Math.round((tm * x.w) / sw) })),
        porP: S.productos.map((pr, j) => ({
          p: pr.nombre,
          color: pr.color,
          tm: Math.round(tm * [0.5, 0.3, 0.2][j]),
        })),
      },
      datos: null,
    };
  });
  return S;
}
