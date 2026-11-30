# Titanic · abril de 1912

El viaje inaugural del RMS Titanic sobre un mapa del Atlántico Norte: la derrota real con horarios, un reloj de a bordo que corre a varias velocidades y la bitácora de lo que fue pasando, de Southampton al rescate del Carpathia.

SvelteKit 5 + TypeScript. El mapa es Canvas 2D con d3-geo sobre TopoJSON local (`static/data`, de `world-atlas`): sin tiles, sin API keys, funciona sin red. Mapas y estilos heredados de `ruta_logistica`.

```sh
npm install   # con engine-strict global hay que pasar --engine-strict=false
npm run dev   # http://localhost:1912
```

`?t=1912-04-14T23:40` abre el viaje en ese momento (hora del barco).

- `src/lib/domain/viaje.ts`: puertos, derrota fechada del Titanic, bitácora y avisos de hielo. Datos puros, sin renderer.
- `src/lib/domain/barcos.ts`: los otros barcos del relato (New York, Carpathia, Californian y los que solo entran por radio).
- `src/lib/domain/derrota.ts`, `tiempo.ts`, `geo.ts`: derrotas fechadas genéricas, la hora del barco y geometría esférica.
- `src/lib/state/reloj.svelte.ts`: el reloj del viaje (rAF, velocidades, freno donde hay hechos seguidos, pausa de lectura al caer cada hecho, espacio para pausar).
- `src/lib/state/camara.svelte.ts`: pedidos de encuadre de los paneles al mapa.
- `src/lib/map/AtlanticMap.svelte`: el mapa. Su cámara automática abre cerca de Southampton (la salida y el New York), y baja sola por etapas desde el primer aviso de hielo del 14 (09:00), se cierra sobre el escenario del hundimiento con el aviso del Californian (19:30), se abre hasta Cape Race de las 23:00 al choque, y vuelve al Atlántico entero si regresas antes; se apaga con su botón.
- `src/lib/ui/Reloj.svelte`, `Bitacora.svelte`: los paneles.

Las horas, posiciones y citas vienen de las investigaciones de 1912 (Senado de EE. UU. y Comisión británica). De los barcos que mandaron avisos de hielo no quedó registrada su posición, así que el mapa dibuja el hielo que reportaron, no a ellos.
