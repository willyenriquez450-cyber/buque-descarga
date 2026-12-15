# Descarga de buque · TAGSA

Tablero web para controlar la descarga de buques graneleros en puerto (maíz, soya, DDGS, trigo).
Muestra el buque con sus bodegas, el avance por proveedor, producto y bodega, las unidades en circuito,
el ritmo, las alertas y la hora estimada de fin. Importa y exporta Excel.

**En línea:** https://willyenriquez450-cyber.github.io/buque-descarga/

---

## Contenido

1. [Funciones](#funciones)
2. [Estructura del proyecto](#estructura-del-proyecto)
3. [Arquitectura](#arquitectura)
4. [Datos y formatos](#datos-y-formatos)
5. [Compartir con todos](#compartir-con-todos)
6. [Desarrollo local](#desarrollo-local)
7. [Publicación](#publicación)
8. [Configuración avanzada](#configuración-avanzada)

---

## Funciones

| Ventana | Qué muestra |
|---|---|
| **Resumen** | Buque animado (cielo según la hora, grúas trabajando de B1 a B4), % descargado, cifras clave, alertas de unidades fuera de operación, semáforo por transporte, meta de fin y arrastre general. |
| **Unidades** | Unidades en circuito por bloque de 4 horas, número de unidad (#N) según el listado, estado (en circuito, adentro sin cerrar peso, fuera), total de TM, y con **Ver detalle** cada salida con su hora, sus TM y la vuelta aprox. Resumen por transporte y bitácora. |
| **Avance** | Avance por producto y por bodega, e historial de buques terminados. |
| **Indicadores** | Cifras grandes (descargado, pendiente, viajes, promedio por viaje, horas operadas y TM por hora operada), descarga por hora, avance acumulado, avance por bodega y proveedor, demoras que se descuentan de las horas operadas, mapa de calor por día y hora, y vueltas por unidad por día. |
| **Configuración** | Proveedores, transportes con sus listados de pilotos, datos del buque, bodegas con producto y productos. |

Otras funciones:

- **Presentación**: pantalla completa con solo lo importante (también con `#presentacion` en el link).
- **Reporte de Excel** con diseño TAGSA, que se puede volver a importar.
- **Historial de buques**: al terminar un buque se guarda su resumen y todos sus viajes.
- **Compartir**: lo que se carga en el equipo principal lo ven todos los que abren el link.
- **Deshacer** los últimos 30 cambios.

Reglas de cálculo:

- Solo cuentan los viajes cuyas placas están en tus listados **y** que en el arrastre vienen con el mismo transporte del listado. Una placa nueva de un transporte listado sale en Alertas con el botón **+ Agregar**.
- Las TM se muestran con el dato exacto del arrastre (sin redondear).
- Todas las horas son de Guatemala, en 24 h con a. m. / p. m. (05:21 a. m., 13:00 p. m.). Si el arrastre trae horas en UTC, se corrigen solas.
- **Fin estimado** = hora del último arrastre + TM que faltan ÷ ritmo de las últimas 3 h. Solo cambia al pegar un arrastre nuevo.

## Estructura del proyecto

```
buque-descarga/
├── index.html              Estructura de la página y las 4 ventanas
├── css/
│   └── estilos.css         Diseño y colores de la marca TAGSA
├── js/
│   ├── app/                Lógica de la página, un archivo por tema (se cargan en este orden)
│   │   ├── utilidades.js   Formatos de números y horas de Guatemala, textos, regiones
│   │   ├── clima.js        Clima real y hora de Puerto Quetzal para la escena del barco
│   │   ├── ejemplo.js      Datos de ejemplo de la primera vez
│   │   ├── estado.js       Estado de la página (S) y avisos
│   │   ├── listados.js     Qué viajes cuentan: placa del listado + mismo transporte
│   │   ├── arrastre.js     Leer el arrastre (pegado o Excel) y repartirlo a proveedores
│   │   ├── calculos.js     Unidades en circuito, totales, ritmo, fin estimado, bodegas
│   │   ├── pantalla.js     Encabezado, cifras clave, barco y reloj
│   │   ├── historial.js    Historial de buques y arrastre general
│   │   ├── paneles.js      Alertas, semáforo, meta de fin, Unidades y Configuración
│   │   ├── avisos.js       Alertas al cel (notificaciones) de las alertas rojas
│   │   ├── ejecutivo.js    Indicadores: panorama, rendimiento, bodegas, demoras, flota y comparar
│   │   ├── cierre.js       Reporte de cierre del buque (PDF)
│   │   ├── guardado.js     Guardar en el equipo y Compartir en vivo (GitHub)
│   │   ├── eventos.js      Botones y formularios
│   │   ├── excel.js        Importar y exportar Excel
│   │   └── inicio.js       Arranque: cargar datos, en vivo cada 8 s, versión nueva
│   ├── barco.js            Dibujo SVG del buque, bodegas, grúas y mar
│   ├── qrcode.js           Librería de códigos QR (Kazuhiko Arase, MIT) para pasar la llave
│   └── reporte.js          Reporte de Excel con diseño TAGSA
├── img/
│   ├── logo-tagsa.png
│   └── favicon.png
├── data/
│   └── estado.json         Datos compartidos (los escribe el botón Compartir)
├── plantillas/
│   ├── plantilla_arrastre.xlsx
│   ├── plantilla_pilotos.xlsx
│   └── plantilla_descarga_buque.xlsx
├── .vscode/                Extensión recomendada (Live Server)
├── .editorconfig           Formato común del código
├── .prettierrc.json        Reglas de formato (Prettier)
├── package.json            Comandos para correr y revisar
├── publicar.sh             Sube la versión antes de publicar
├── version.json            Versión publicada (las páginas abiertas se actualizan solas)
├── LICENSE                 Derechos de autor
└── README.md
```

## Arquitectura

Es una página estática: HTML, CSS y JavaScript sin framework ni paso de compilación.

```
 Arrastre (pegado / Excel) ─┐
 Listados de pilotos ───────┤
 Buque y proveedores ───────┤
                            ▼
                 Estado  S  (js/app/)
                            │
          ┌─────────────────┼─────────────────────┐
          ▼                 ▼                     ▼
     Cálculos          Pantallas            Guardado
  (TM, ritmo,      (render de cada     localStorage del equipo
   circuito,        ventana +           + data/estado.json en
   alertas)         barco.js)           GitHub (Compartir)
                                              │
                                              ▼
                                   Los que abren el link leen
                                   data/estado.json cada 8 s
```

- **Estado (`S`)**: un solo objeto con buque, proveedores, productos, transportes, viajes, arrastre e historial.
  Cada cambio pasa por `cambio()`, que guarda una foto para Deshacer, guarda en el equipo, vuelve a pintar y programa la publicación.
- **Filtro por pilotos**: si hay listados, las secciones de unidades, transportes, bitácora, semáforo y alertas usan solo esas placas.
  El % del buque usa todo el arrastre.
- **Librerías externas** (se cargan de cdnjs): SheetJS 0.18.5 para leer Excel y ExcelJS 4.4.0 para el reporte (esta se carga solo al exportar).
  Las letras Barlow y Barlow Condensed vienen de Google Fonts.

## Datos y formatos

**Arrastre general** (una fila por viaje, como sale el Excel "Hoja1"):

`# · Ciclo · Pase · Placa · Transporte · Fecha · Peso · Saldo Acum. · Pendiente · Bultos`

- Son obligatorias: Placa, Transporte, Fecha y Peso (en TM, o en kg si pasa de 200).
- El **Pase** funciona como boleta, para no repetir viajes.
- **Saldo Acum. + Pendiente** dan el total del buque.
- Una fila con Placa y Fecha pero sin Peso cuenta como "adentro, sin cerrar peso".
- También reconoce las columnas Boleta, Hora salida, Hora entrada, Piloto, Proveedor, Producto y Bodega.

**Listado de pilotos** (uno por transporte, hasta 5): Piloto, Placa, Licencia, Teléfono.

**Proveedores**: Proveedor, Producto, Bodega, Asignado TM (opcional).

En `plantillas/` hay plantillas de cada uno. El reporte exportado trae hojas de datos (Arrastre, Pilotos, Proveedores, Productos, Buque) que se pueden importar en otro equipo.

**Alertas**: avisan cuando un transporte sacó unidades de la operación, es decir, más de 4 h sin aparecer en el arrastre. También muestran la hora de la última actualización del arrastre.

## Compartir con todos

1. Saca una llave *fine-grained* en GitHub. Debe tener acceso solo a este repositorio y el permiso **Contents: Read and write**.
2. En el tablero, toca **Compartir**, pega la llave y dale **Encender**.
3. Desde ese equipo, cada cambio se publica solo en `data/estado.json`.
4. Todos los que tienen abierto el link (2, 3 o 10 equipos) ven los cambios **en vivo, en unos 10 segundos**, sin recargar.
   La página consulta `data/estado.json` directo en GitHub cada 8 s; si no cambió, GitHub contesta 304 y no gasta consultas.
   Si GitHub no responde, usa la copia de GitHub Pages.

Para usar la misma llave en otro equipo (por ejemplo el iPhone) sin escribirla: en **Compartir**, toca **Pasar la llave a otro equipo** y escanea el código QR con la cámara del otro equipo. La llave se guarda sola en ese equipo, que empieza con los datos compartidos.

La llave se guarda solo en el navegador de ese equipo y nunca va dentro del código.

## Desarrollo local

Con VS Code:

1. **Archivo → Abrir carpeta** y elige `buque-descarga`.
2. Instala la extensión recomendada **Live Server**.
3. Toca **Go Live**.

Con Node.js:

```bash
npm start        # sirve la página en http://localhost:8080
npm run check    # revisa que el JavaScript no tenga errores de sintaxis
npm run format   # da formato al código con Prettier (reglas en .prettierrc.json)
```

## Publicación

Está en GitHub Pages desde la rama `main`, siempre con el mismo link.

Antes de subir cambios de código se corre `./publicar.sh` (o `npm run version`): sube el número de versión en `index.html` y en `version.json`.
Las páginas que ya están abiertas revisan `version.json` cada minuto y se recargan solas con la versión nueva.

## Configuración avanzada

| Dónde | Qué |
|---|---|
| `js/app/utilidades.js` → `CON_REGIONES` | Enciende las pestañas Plan Pacífico / Plan Atlántico (apagado). |
| `js/app/ejemplo.js` → `ejemplo()` | Datos de ejemplo que se ven la primera vez. |
| `css/estilos.css` → `:root` | Colores de la marca y espaciado. |
| `?cielo=dia` / `noche` / `amanecer` / `atardecer` | Fuerza el cielo para probar. |

## Licencia

Copyright © 2026 Willy Enriquez. Todos los derechos reservados.
No se permite usar ni copiar este software sin permiso por escrito. Ver [LICENSE](LICENSE).

---

Desarrollado por Willy Enriquez para la operación de TAGSA · Transporte a Granel, S.A. · Guatemala
