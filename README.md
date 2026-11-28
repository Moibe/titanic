# Titanic · abril de 1912

El viaje inaugural del RMS Titanic sobre un mapa del Atlántico Norte: la derrota real con horarios, un reloj de a bordo que corre a varias velocidades y la bitácora de lo que fue pasando, de Southampton al rescate del Carpathia.

SvelteKit 5 + TypeScript. El mapa es Canvas 2D con d3-geo sobre TopoJSON local (`static/data`, de `world-atlas`): sin tiles, sin API keys, funciona sin red. Mapas y estilos heredados de `ruta_logistica`.

```sh
npm install   # con engine-strict global hay que pasar --engine-strict=false
npm run dev   # http://localhost:5100
```

`?t=1912-04-14T23:40` abre el viaje en ese momento (hora del barco).

- `src/lib/domain/viaje.ts` — puertos, derrota fechada, bitácora. Datos puros, sin renderer.
- `src/lib/state/reloj.svelte.ts` — el reloj del viaje (rAF, velocidades, pausa con espacio).
- `src/lib/map/AtlanticMap.svelte` — el mapa.
- `src/lib/ui/Reloj.svelte`, `Bitacora.svelte` — los paneles.
