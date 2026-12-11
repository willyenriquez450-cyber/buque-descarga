# Descarga de buque · TAGSA

Tablero web para seguir la descarga de un buque granelero (maíz, soya, DDGS o lo que pongas):
buque con bodegas, avance por proveedor, producto y bodega, unidades en circuito, ritmo y hora estimada de fin.
Importa y exporta Excel.

## Cómo abrirlo en Visual Studio Code

1. Descomprime `buque-descarga.zip` en una carpeta.
2. En VS Code: **Archivo > Abrir carpeta…** y elige la carpeta `buque-descarga`.
3. VS Code te va a sugerir la extensión **Live Server** (de Ritwick Dey). Instálala.
4. Clic derecho en `index.html` > **Open with Live Server**. Se abre en el navegador y se recarga solo cuando cambias algo.

También funciona con doble clic en `index.html`, sin VS Code.

> Necesita internet para las letras (Google Fonts) y para leer y crear Excel (librería SheetJS desde cdnjs).

## Cómo se usa en la operación

1. En **Buque y operación** pon el nombre y la **carga total del buque** (ej. 35,000 TM). La cantidad por bodega es opcional; si no la pones, se reparte parejo.
2. En **Arrastre general** pega las filas del arrastre (copiadas de tu Excel, con encabezados) y dale **Procesar**, o usa **Importar arrastre (Excel)**.
3. De ahí sale todo solo: TM descargadas, lo que queda en el buque, unidades por transporte, bitácora por hora ("Transporte X sacó N unidades") y ritmo.
4. Cada vez que tengas el arrastre actualizado, pégalo completo otra vez (reemplaza) o marca "Agregar" para sumar solo los viajes nuevos (no repite boletas).

Formato del arrastre general (como sale el Excel "Hoja1"): **# · Ciclo · Pase · Placa · Transporte · Fecha · Peso · Saldo Acum. · Pendiente · Bultos**. Obligatorias: Placa, Transporte, Fecha y Peso (TM). El **Pase** se usa como boleta para no repetir viajes, y **Saldo Acum. + Pendiente** da el total del buque si no lo escribes a mano. El nombre del piloto sale de tus listados por la placa. También reconoce columnas como Boleta, Hora salida, Piloto, Proveedor, Producto y Bodega si vienen. Mira `plantilla_arrastre.xlsx` y `plantilla_pilotos.xlsx`.

- El **% del buque** y el barco usan todo el arrastre (todos los transportes). Los paneles de transporte, unidades y bitácora usan solo tus pilotos si "Solo mis pilotos" está marcado.
Si un camión tiene hora de entrada pero todavía no tiene peso, cuenta como **en circuito**.

## Proveedores y pilotos

- **Agregar Excel** en Proveedores: sube un Excel con columnas Proveedor, Producto, Bodega, Asignado TM (opcional). Agrega los nuevos y actualiza los que ya existen.
- **Transportes y listados de pilotos**: hasta 5 transportes. A cada uno súbele su Excel de pilotos (Piloto, Placa, Licencia, Teléfono). Con las placas, el tablero asigna cada viaje del arrastre a su transporte y cuenta los viajes de cada piloto.

## Panel del gerente

- **Por transporte**: unidades, TM, promedio de TM por viaje y por unidad, y la unidad que más lleva.
- **Alertas**: unidades que el transporte sacó de la operación (más de 4 h sin aparecer en el arrastre), unidades que entraron y no han cerrado peso (filas del arrastre con Placa y Fecha pero sin Peso), bajas o subidas de ritmo, si vamos tarde o a tiempo contra la meta, bodegas por terminar, unidades del listado sin viajes y arrastre desactualizado.
- **Semáforo por transporte**: unidades activas contra las del listado, vuelta promedio, unidades paradas y TM/h de las últimas 3 h.
- **Meta de fin**: pones la hora en que hay que terminar y te dice el ritmo necesario y cuántas unidades hacen falta en circuito.
- **Presentación**: botón arriba a la derecha; oculta lo administrativo y deja solo lo importante, en pantalla completa. También se abre con `#presentacion` al final del enlace.

## Unidades en circuito

- Cuando subes listados de pilotos, del arrastre general solo cuentan los viajes de las placas y pilotos que están en tus listados.
- **En circuito** = unidades que salieron en el bloque de 4 horas elegido (00–04, 04–08 … 20–24), o que entraron en ese bloque y no han salido si el arrastre trae hora de entrada. Igual que la bitácora, se elige la fecha y el bloque.
- La tabla muestra estado, placa, piloto, transporte, viajes, TM, última salida, vuelta promedio y las horas de salida del día elegido.
- En la bitácora, al tocar un transporte se despliegan las unidades que sacó en ese bloque, con hora, placa y piloto.

## Dónde se guardan los datos

- En el navegador de cada computadora (localStorage). Si cierras y vuelves a abrir, ahí siguen.
- Para pasar los datos a otra computadora o guardarlos, usa **Exportar Excel** y luego **Importar Excel**.
- `plantilla_descarga_buque.xlsx` es una plantilla para llenar desde cero.

## Formato del Excel

- Hoja **Buque**: Campo, Valor (Nombre, Viaje, Muelle, Carga total TM, Bodegas, Inicio de descarga, Bodega 1 TM…).
- Hoja **Proveedores** (opcional): Proveedor, Producto, Bodega, Asignado TM.
- Hoja **Arrastre** (opcional): igual que la plantilla de arrastre.
- Hoja **Productos** (opcional): Producto, Color (ej. `#e9b824`).

## Archivos

| Archivo | Qué hace |
|---|---|
| `index.html` | Estructura de la página |
| `css/estilos.css` | Colores, letras y diseño (colores de la marca TAGSA arriba del archivo) |
| `js/barco.js` | Dibuja el buque, las bodegas, grúas y el mar |
| `js/app.js` | Datos, cálculos, tabla de proveedores, guardado y Excel |
| `img/` | Logo y favicon |

Para cambiar los datos de ejemplo, edita `EJEMPLO` al inicio de `js/app.js`.

## Plan Pacífico y Plan Atlántico (apagado por ahora: `CON_REGIONES` en js/app.js)

Arriba hay una pestaña por región. Cada plan guarda sus propios datos (arrastre, proveedores, transportes, pilotos e historial). Link directo: `?region=pacifico` o `?region=atlantico`.

## Historial de buques

Cuando termines un buque, dale **Terminar buque y guardar** (en "Buque y operación" o en "Historial de buques"). Se guarda el resumen (TM, viajes, duración, ritmo, por transporte y por producto) y todos los viajes. El tablero queda listo para el siguiente buque y tus listados de pilotos se quedan. Desde el historial puedes buscar un buque, ver su detalle, bajar su Excel, abrirlo otra vez en el tablero o borrarlo.

Los datos se guardan en el navegador de cada equipo. Para pasarlos a otro equipo, usa Exportar/Importar Excel.

## Bodegas con tu producto

En Configuración → Buque y operación toca las bodegas que traen tu carga. Si es una sola (ej. B3 con 1,000 TM), deja solo esa: el barco descarga solo esa bodega y las demás salen "sin carga". El arrastre no necesita columna de bodega.

## Ventanas

La página está en 4 ventanas: **Resumen** (barco, cifras, alertas, semáforo, meta y arrastre), **Unidades** (unidades en circuito, por transporte y bitácora), **Avance** (producto, bodegas e historial) y **Configuración** (proveedores, listados de pilotos, buque y productos). Cada unidad lleva su número (#1, #2…) según el orden en el listado de su transporte.

## Reporte de Excel

**Exportar Excel** saca un reporte con diseño TAGSA: hoja Resumen (logo, avance, cifras, por transporte, por bodega y unidades fuera de operación), Bitácora cada 4 horas, Unidades, y hojas de datos (Arrastre, Pilotos, Proveedores, Productos, Buque). Ese mismo archivo se puede **importar** en otro equipo con Importar Excel y trae todo, incluidos los listados de pilotos.

## Compartir con todos

En **Configuración → Compartir con todos** pegas una llave de GitHub (fine-grained, solo este repositorio, permiso *Contents: Read and write*). Desde ese equipo, cada cambio se publica solo en `data/estado.json`. Quien abra el link sin llave ve esos datos y se actualizan cada minuto (GitHub Pages tarda 1 a 2 min en publicarlos). La llave se guarda solo en el navegador de ese equipo.
