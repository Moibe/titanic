<script lang="ts">
	import { geoGraticule10, geoMercator, geoPath } from 'd3-geo';
	import type { GeoPath, GeoProjection } from 'd3-geo';
	import { interpolateZoom, type ZoomInterpolator } from 'd3-interpolate';
	import { select } from 'd3-selection';
	import { zoom as d3zoom, zoomIdentity, type ZoomTransform } from 'd3-zoom';
	import type { Polygon } from 'geojson';
	import { untrack } from 'svelte';
	import { BARCO, BARCOS, ESCENARIO, ESCENARIO_AVISOS, ESCENARIO_CAPE_RACE, enMapa, type Barco } from '#lib/domain/barcos.ts';
	import { NMI_KM, nudosEn, posicionEn, rumboEn, trazoEn, type Punto } from '#lib/domain/derrota.ts';
	import type { LonLat } from '#lib/domain/geo.ts';
	import {
		AVISOS,
		CAPE_RACE,
		CHOQUE,
		CON_CAPE_RACE,
		DERROTA,
		DERROTA_COMPLETA,
		EN_PUERTO,
		EVENTOS,
		HUNDIMIENTO,
		NOCHE,
		PECIO,
		PUERTOS,
		RUTA_PREVISTA,
		estelaHasta,
		horaCorta,
		indiceEn,
		millas,
		nudos,
		posicion,
		puntosDelHielo,
		type Evento,
		type Hielo,
		type Puerto
	} from '#lib/domain/viaje.ts';
	import { camara } from '#lib/state/camara.svelte.ts';
	import { reloj } from '#lib/state/reloj.svelte.ts';
	import { loadWorld, type WorldGeometry } from './world';

	/**
	 * El Atlántico Norte en Canvas 2D, vectorial a devicePixelRatio: costas,
	 * retícula y la derrota completa horneadas en `Path2D` una sola vez en
	 * espacio proyectado; el transform de d3-zoom va al contexto, no a la
	 * proyección. Encima, por frame y en espacio de pantalla: el hielo que van
	 * avisando, lo navegado (línea de luz), los otros barcos del relato, la
	 * radio mientras se lee un hecho, el Titanic y, al final, los nombres,
	 * colocados para que no se pisen entre sí ni a las marcas.
	 */

	/**
	 * El encuadre inicial: de Nueva York a Southampton con aire alrededor.
	 * El anillo va en sentido horario: en d3-geo el interior de un polígono es
	 * lo que queda a la derecha al recorrerlo, y al revés sería todo el planeta
	 * menos esta caja.
	 */
	const ENCUADRE: Polygon = {
		type: 'Polygon',
		coordinates: [
			[
				[-78, 36],
				[-78, 55],
				[4, 55],
				[4, 36],
				[-78, 36]
			]
		]
	};

	/** La línea de luz del Titanic. */
	const LUZ = '#cfeeff';
	/** El choque, el pecio, el CQD. */
	const ROJO = '#ff6b6b';
	/** Los avisos de hielo. */
	const HIELO = '#bfe3ff';
	const FUENTE = '600 10px Inter, "Segoe UI", system-ui, sans-serif';
	const FUENTE_HIELO = 'italic 500 9.5px Inter, "Segoe UI", system-ui, sans-serif';

	type Lado = 'derecha' | 'izquierda' | 'arriba' | 'abajo';
	/** Por dónde prefiere cada uno su nombre, en orden: gana el primer lado libre. */
	const LADOS: Record<string, Lado[]> = {
		titanic: ['izquierda', 'abajo', 'arriba', 'derecha'],
		'new-york': ['arriba', 'abajo', 'izquierda', 'derecha'],
		californian: ['arriba', 'izquierda', 'derecha', 'abajo'],
		carpathia: ['derecha', 'abajo', 'arriba', 'izquierda']
	};
	const LADOS_COMUNES: Lado[] = ['derecha', 'arriba', 'abajo', 'izquierda'];

	type Aviso = Evento & { hielo: Hielo };
	/** Los hechos que traen un aviso de hielo. */
	const AVISOS_DE_HIELO = EVENTOS.filter((e): e is Aviso => !!e.hielo);

	type Hover =
		| { tipo: 'titanic' }
		| { tipo: 'barco'; barco: Barco }
		| { tipo: 'puerto'; puerto: Puerto }
		| { tipo: 'hielo'; evento: Aviso };

	function clave(h: Hover | null): string {
		if (!h) return '';
		switch (h.tipo) {
			case 'titanic':
				return 'titanic';
			case 'barco':
				return `barco:${h.barco.id}`;
			case 'puerto':
				return `puerto:${h.puerto.id}`;
			case 'hielo':
				return `hielo:${h.evento.t}`;
		}
	}

	/**
	 * Lo que se puede señalar este frame. `d` da la distancia del puntero a la
	 * marca, o Infinity si no le atina; `prioridad` desempata a favor de lo que
	 * está encima (el Titanic sobre un barco, un barco sobre el hielo).
	 */
	type Diana = { hover: Hover; prioridad: number; d: (x: number, y: number) => number };
	const cerca = (d: number, alcance: number) => (d < alcance ? d : Infinity);

	type Caja = [x0: number, y0: number, x1: number, y1: number];
	type Etiqueta = {
		texto: string;
		x: number;
		y: number;
		/** El radio de su marca: el texto va por fuera. */
		r: number;
		color: string;
		lados: Lado[];
		/** Se pone aunque no quepa sin pisar a otra: puertos, el Titanic, lo del hecho actual. */
		fija: boolean;
		fuente?: string;
		espaciado?: string;
	};

	let host = $state.raw<HTMLDivElement>();
	let canvas = $state.raw<HTMLCanvasElement>();
	let transform = $state.raw<ZoomTransform>(zoomIdentity);

	let width = 0;
	let height = 0;
	let dpr = 1;
	let projection: GeoProjection | null = null;
	let path: GeoPath | null = null;
	let world: WorldGeometry | null = null;
	let landPath: Path2D | null = null;
	let coastPath: Path2D | null = null;
	let bordersPath: Path2D | null = null;
	let graticulePath: Path2D | null = null;
	let derrotaPath: Path2D | null = null;
	let previstaPath: Path2D | null = null;
	let zoomBehaviour: ReturnType<typeof d3zoom<HTMLCanvasElement, unknown>> | null = null;
	let frame = 0;
	let worldBounds: [[number, number], [number, number]] = [
		[0, 0],
		[0, 0]
	];

	let hover = $state.raw<Hover | null>(null);
	let pointer = $state({ x: 0, y: 0 });
	let innerWidth = $state(0);
	/** Lo señalable del último frame, en pantalla. */
	let dianas: Diana[] = [];

	// Los paneles viven a la izquierda: el mapa se encuadra dejándoles sitio.
	const MARGEN_IZQ = 300;

	function rebuild() {
		if (!width || !height) return;
		projection = geoMercator();
		projection.fitExtent(
			[
				[Math.min(MARGEN_IZQ, width * 0.3), 24],
				[width - 110, height - 24]
			],
			ENCUADRE
		);
		path = geoPath(projection);
		worldBounds = path.bounds({ type: 'Sphere' });
		zoomBehaviour?.translateExtent(worldBounds);
		bakeStatic();
	}

	function bakeStatic() {
		if (!path) return;
		graticulePath = new Path2D(path(geoGraticule10()) ?? '');
		derrotaPath = new Path2D(path({ type: 'LineString', coordinates: DERROTA_COMPLETA }) ?? '');
		previstaPath = new Path2D(path({ type: 'LineString', coordinates: RUTA_PREVISTA }) ?? '');
		if (world) {
			landPath = new Path2D(path(world.land) ?? '');
			coastPath = new Path2D(path(world.coastline) ?? '');
			bordersPath = new Path2D(path(world.borders) ?? '');
		}
	}

	function viewCentre(): [number, number] | null {
		if (!projection?.invert || !width || !height) return null;
		return projection.invert([transform.invertX(width / 2), transform.invertY(height / 2)]) as
			| [number, number]
			| null;
	}

	function lookAt(lonLat: [number, number] | null, k: number) {
		if (!canvas || !zoomBehaviour || !projection) return;
		const p = lonLat ? projection(lonLat) : null;
		let next = p ? zoomIdentity.translate(width / 2 - k * p[0], height / 2 - k * p[1]).scale(k) : transform;
		next = zoomBehaviour.constrain()(
			next,
			[
				[0, 0],
				[width, height]
			],
			zoomBehaviour.translateExtent()
		);
		select(canvas).call(zoomBehaviour.transform, next);
	}

	/** Un lon/lat en pantalla, con el zoom de ahora. */
	function pantalla(ll: LonLat): [number, number] | null {
		const q = projection?.(ll);
		return q ? [transform.applyX(q[0]), transform.applyY(q[1])] : null;
	}

	/** El rumbo de una derrota en `t`, en pantalla (radianes, 0 = hacia la derecha). */
	function rumboPantalla(puntos: Punto[], t: number): number {
		const [a, b] = rumboEn(puntos, t);
		const pa = projection?.(a);
		const pb = projection?.(b);
		if (!pa || !pb) return 0;
		const dx = pb[0] - pa[0];
		const dy = pb[1] - pa[1];
		return dx || dy ? Math.atan2(dy, dx) : 0;
	}

	// ---- cámara ----------------------------------------------------------------

	/**
	 * Un vuelo de cámara entre dos vistas, cada una [centro x, centro y, ancho
	 * visible] en espacio de ruta sin zoom. `interpolateZoom` (van Wijk y Nuij)
	 * hace el camino suave: en un salto largo se aleja un poco, cruza y vuelve a
	 * acercarse, y en una bajada el destino no resbala por la pantalla.
	 */
	type Vuelo = { camino: ZoomInterpolator; start: number; ms: number };
	let vuelo: Vuelo | null = null;
	const VUELO_MS = 1100;
	let siguiendo = $state(false);

	/** Vuela de la vista de ahora a [centro x, centro y, zoom] en `ms`. */
	function volar([x, y, k]: [number, number, number], ms = VUELO_MS) {
		if (!width) return;
		vuelo = {
			camino: interpolateZoom(
				[transform.invertX(width / 2), transform.invertY(height / 2), width / transform.k],
				[x, y, width / k]
			),
			start: performance.now(),
			ms
		};
		requestDraw();
	}

	function volarA(lonLat: LonLat, k: number) {
		const p = projection?.(lonLat);
		if (p) volar([p[0], p[1], k]);
	}

	/**
	 * El hueco mínimo a encuadrar, en px sin zoom. Pequeño a propósito: al final
	 * del relato el Carpathia y el Californian paran a 2 millas uno del otro, y
	 * solo se distinguen de cerca.
	 */
	const HUECO_MIN = 12;
	/** Lo más que se acerca un encuadre (un hecho, el escenario de la noche): más cerca se pierde el contexto. */
	const ZOOM_ENCUADRE = 12;
	/** El zoom al que se va a ver un sitio solo (un puerto, un barco, el Titanic sin nadie más). */
	const ZOOM_SITIO = 6;

	/** La vista [centro x, centro y, zoom] que encuadra unos puntos en el área libre, entre los paneles y el borde derecho. */
	function encuadre(puntos: LonLat[]): [number, number, number] | null {
		if (!projection || !width || !puntos.length) return null;
		const xy = puntos.map((ll) => projection!(ll)).filter((q): q is [number, number] => !!q);
		if (!xy.length) return null;
		const xs = xy.map((q) => q[0]);
		const ys = xy.map((q) => q[1]);
		const x0 = Math.min(...xs);
		const x1 = Math.max(...xs);
		const y0 = Math.min(...ys);
		const y1 = Math.max(...ys);
		const libre = width - Math.min(MARGEN_IZQ, width * 0.3) - 110;
		const solo = x1 - x0 < 1 && y1 - y0 < 1;
		const k = solo
			? Math.max(transform.k, ZOOM_SITIO)
			: Math.max(
					1,
					Math.min(ZOOM_ENCUADRE, 0.6 * Math.min(libre / Math.max(x1 - x0, HUECO_MIN), (height - 120) / Math.max(y1 - y0, HUECO_MIN)))
				);
		return [(x0 + x1) / 2, (y0 + y1) / 2, k];
	}

	/** Vuela a encuadrar unos puntos: un hecho, un barco, un aviso de hielo. */
	function encuadrar(puntos: LonLat[]) {
		const destino = encuadre(puntos);
		if (!destino) return;
		siguiendo = false;
		volar(destino);
	}

	function pasoCamara(now: number) {
		if (!vuelo || !canvas || !zoomBehaviour) return;
		const u = Math.max(0, Math.min(1, (now - vuelo.start) / vuelo.ms));
		const e = u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2;
		const [x, y, w] = vuelo.camino(e);
		const k = width / w;
		select(canvas).call(zoomBehaviour.transform, zoomIdentity.translate(width / 2 - k * x, height / 2 - k * y).scale(k));
		if (u >= 1) vuelo = null;
	}

	function seguir() {
		if (vuelo || !siguiendo || !canvas || !zoomBehaviour || !projection) return;
		const p = projection(posicion(reloj.t));
		if (!p) return;
		const k = transform.k;
		select(canvas).call(zoomBehaviour.transform, zoomIdentity.translate(width / 2 - k * p[0], height / 2 - k * p[1]).scale(k));
	}

	function seguirBarco() {
		siguiendo = true;
		volarA(posicion(reloj.t), Math.max(transform.k, 3));
	}

	function reencuadrar() {
		siguiendo = false;
		// De vuelta al encuadre: el centro de pantalla a zoom 1, en espacio de ruta.
		volar([width / 2, height / 2, 1]);
	}

	// ---- la cámara sola ------------------------------------------------------------

	/**
	 * La cámara sola: abre cerca de Southampton, para la salida y el casi
	 * choque con el New York; el cruce se ve entero y, desde que el relato pasa
	 * a ser entre barcos, baja por etapas. Con el primer aviso de hielo, al tramo que
	 * le queda al Titanic hasta el hielo; con el aviso del Californian, al
	 * escenario del hundimiento; mientras Phillips trabaja con Cape Race se
	 * abre hasta el cabo, y con el choque vuelve a cerrarse. Si mueves el reloj,
	 * va a la etapa que toque. Solo se mueve al cambiar de etapa: entre medias
	 * la cámara es tuya, y con el botón se apaga del todo.
	 */
	type Acto = 'southampton' | 'viaje' | 'avisos' | 'noche' | 'cape-race';
	let camaraSola = $state(true);
	/** La etapa que está mostrando; null para que decida en el siguiente frame. */
	let acto: Acto | null = 'viaje';
	/** La bajada dura lo que la pausa de lectura del hecho que la dispara: aterriza cuando el reloj sigue. */
	const BAJADA_MS = 2400;

	function actoEn(t: number): Acto {
		if (t < EN_PUERTO) return 'southampton';
		if (t < AVISOS) return 'viaje';
		if (t < NOCHE) return 'avisos';
		if (t >= CON_CAPE_RACE && t < CHOQUE) return 'cape-race';
		return 'noche';
	}

	function camaraDelRelato() {
		if (!camaraSola || !projection || !width) return;
		const toca = actoEn(reloj.t);
		if (toca === acto) return;
		const destino: [number, number, number] | null =
			toca === 'viaje'
				? [width / 2, height / 2, 1]
				: encuadre(
						toca === 'southampton'
							? [PUERTOS[0].lonLat]
							: toca === 'avisos'
								? ESCENARIO_AVISOS
								: toca === 'noche'
									? ESCENARIO
									: ESCENARIO_CAPE_RACE
					);
		if (!destino) return;
		acto = toca;
		siguiendo = false;
		volar(destino, toca === 'viaje' ? 1600 : BAJADA_MS);
	}

	function alternarCamaraSola() {
		camaraSola = !camaraSola;
		// Al encenderla, que vaya a donde toca ahora.
		if (camaraSola) {
			acto = null;
			requestDraw();
		}
	}

	// ---- dibujo ---------------------------------------------------------------

	const animando = () => !!vuelo || reloj.corriendo || siguiendo || reloj.retencion > 0;

	function requestDraw() {
		if (frame) return;
		frame = requestAnimationFrame((now) => {
			frame = 0;
			camaraDelRelato();
			pasoCamara(now);
			seguir();
			draw(now);
			if (animando()) requestDraw();
		});
	}

	function conAlfa(hex: string, a: number): string {
		const n = parseInt(hex.slice(1), 16);
		return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
	}

	const CASCO_PX = 11;
	/** Los cascos crecen un poco al acercarse, sin llegar a escala real. */
	const escalaCasco = () => Math.min(1.8, 0.9 + 0.14 * Math.sqrt(transform.k));

	function draw(now = performance.now()) {
		const ctx = canvas?.getContext('2d');
		if (!ctx || !projection) return;
		const t = reloj.t;
		const actual = EVENTOS[indiceEn(t)] ?? null;
		const etiquetas: Etiqueta[] = [];
		const obstaculos: Caja[] = [];
		dianas = [];

		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, width, height);

		const sea = ctx.createLinearGradient(0, 0, 0, height);
		sea.addColorStop(0, '#061225');
		sea.addColorStop(0.55, '#04101f');
		sea.addColorStop(1, '#020a14');
		ctx.fillStyle = sea;
		ctx.fillRect(0, 0, width, height);

		const k = transform.k;
		ctx.save();
		ctx.translate(transform.x, transform.y);
		ctx.scale(k, k);
		ctx.lineJoin = 'round';

		if (graticulePath) {
			ctx.strokeStyle = 'rgba(96, 160, 220, 0.10)';
			ctx.lineWidth = 0.5 / k;
			ctx.stroke(graticulePath);
		}
		if (landPath) {
			ctx.fillStyle = '#0c1a2b';
			ctx.fill(landPath);
		}
		if (coastPath) {
			ctx.strokeStyle = 'rgba(120, 190, 255, 0.34)';
			ctx.lineWidth = 0.7 / k;
			ctx.stroke(coastPath);
		}
		if (bordersPath) {
			ctx.strokeStyle = 'rgba(120, 190, 255, 0.10)';
			ctx.lineWidth = 0.5 / k;
			ctx.stroke(bordersPath);
		}

		// La derrota entera, tenue: el camino que va a recorrer. Y lo previsto
		// hasta Nueva York, punteado: lo que nunca recorrió.
		if (derrotaPath) {
			ctx.strokeStyle = 'rgba(207, 238, 255, 0.16)';
			ctx.lineWidth = 0.9 / k;
			ctx.stroke(derrotaPath);
		}
		if (previstaPath) {
			ctx.save();
			ctx.setLineDash([4 / k, 5 / k]);
			ctx.strokeStyle = 'rgba(207, 238, 255, 0.18)';
			ctx.lineWidth = 0.8 / k;
			ctx.stroke(previstaPath);
			ctx.restore();
		}
		ctx.restore();

		pintarHielo(ctx, t, actual, now, etiquetas);
		pintarNavegado(ctx, t);
		pintarTrazos(ctx, t);
		pintarPuertos(ctx, etiquetas, obstaculos);
		pintarPecio(ctx, t, now, etiquetas, obstaculos);
		pintarCapeRace(ctx, t, actual, etiquetas, obstaculos);
		if (actual?.radio && reloj.retencion > 0) pintarRadio(ctx, actual.radio, t, now);
		if (actual?.radio2 && reloj.retencion > 0) pintarRadio(ctx, actual.radio2, t, now);
		pintarBarcos(ctx, t, actual, now, etiquetas, obstaculos);
		pintarTitanic(ctx, t, now, etiquetas, obstaculos);
		colocar(ctx, etiquetas, obstaculos);

		// Lo señalado ya no está (un barco que salió del relato, el Titanic hundido): fuera la ficha.
		const h = hover;
		if (h && !dianas.some((d) => clave(d.hover) === clave(h))) hover = null;
	}

	/**
	 * Lo que fueron avisando por radio, tal como lo dijeron: puntos con sus
	 * icebergs, la franja del Caronia, la zona del Mesaba. Cada aviso se queda
	 * desde que llega; el del hecho actual, más vivo y con su nombre.
	 */
	function pintarHielo(ctx: CanvasRenderingContext2D, t: number, actual: Evento | null, now: number, etiquetas: Etiqueta[]) {
		for (const e of AVISOS_DE_HIELO) {
			if (e.t > t) continue;
			const vivo = actual === e;
			const hot = clave(hover) === `hielo:${e.t}`;
			const pulso = vivo && reloj.retencion > 0 ? 0.5 + 0.5 * Math.sin(now / 170) : 0;
			const fuerza = vivo || hot ? 1 : 0.45;
			const objetivo: Hover = { tipo: 'hielo', evento: e };
			const h = e.hielo;
			let ancla: [number, number] | null = null;
			let lados: Lado[] = ['abajo', 'derecha', 'izquierda', 'arriba'];
			let r = 4;
			ctx.save();
			if (h.forma === 'zona') {
				const a = pantalla(h.sw);
				const b = pantalla(h.ne);
				if (a && b) {
					const x0 = Math.min(a[0], b[0]);
					const x1 = Math.max(a[0], b[0]);
					const y0 = Math.min(a[1], b[1]);
					const y1 = Math.max(a[1], b[1]);
					ctx.fillStyle = conAlfa(HIELO, 0.03 + 0.06 * fuerza + 0.05 * pulso);
					ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
					ctx.setLineDash([3, 4]);
					ctx.strokeStyle = conAlfa(HIELO, 0.2 + 0.45 * fuerza);
					ctx.lineWidth = 1;
					ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
					ancla = [(x0 + x1) / 2, y1];
					lados = ['abajo', 'arriba'];
					r = 0;
					dianas.push({ hover: objetivo, prioridad: 0, d: (mx, my) => (mx >= x0 && mx <= x1 && my >= y0 && my <= y1 ? 9 : Infinity) });
				}
			} else if (h.forma === 'franja') {
				const a = pantalla(h.de);
				const b = pantalla(h.a);
				if (a && b) {
					ctx.lineCap = 'round';
					ctx.globalCompositeOperation = 'lighter';
					ctx.strokeStyle = conAlfa(HIELO, 0.1 * fuerza + 0.12 * pulso);
					ctx.lineWidth = 6;
					ctx.beginPath();
					ctx.moveTo(a[0], a[1]);
					ctx.lineTo(b[0], b[1]);
					ctx.stroke();
					// La franja, como una hilera de icebergs: altos y bajos alternados, para que se lea como hielo.
					ctx.globalCompositeOperation = 'source-over';
					const n = Math.max(3, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 9) + 1);
					for (let i = 0; i < n; i++) {
						const f = i / (n - 1);
						iceberg(ctx, a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, i % 2 ? 2.4 : 3.2, conAlfa(HIELO, 0.5 + 0.5 * fuerza));
					}
					ancla = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
					lados = ['arriba', 'abajo'];
					r = 4;
					dianas.push({ hover: objetivo, prioridad: 1, d: (mx, my) => cerca(distanciaASegmento(mx, my, a, b), 7) });
				}
			} else {
				const q = pantalla(h.en);
				if (q) {
					if (vivo || hot) {
						ctx.globalCompositeOperation = 'lighter';
						const g = ctx.createRadialGradient(q[0], q[1], 0, q[0], q[1], 16 + pulso * 6);
						g.addColorStop(0, conAlfa(HIELO, 0.3));
						g.addColorStop(1, conAlfa(HIELO, 0));
						ctx.fillStyle = g;
						ctx.fillRect(q[0] - 24, q[1] - 24, 48, 48);
						ctx.globalCompositeOperation = 'source-over';
					}
					const n = h.icebergs;
					for (let i = 0; i < n; i++) iceberg(ctx, q[0] + (i - (n - 1) / 2) * 6, q[1], 3.2, conAlfa(HIELO, 0.5 + 0.5 * fuerza));
					ancla = q;
					r = 3 + (n - 1) * 3;
					dianas.push({ hover: objetivo, prioridad: 1, d: (mx, my) => cerca(Math.hypot(mx - q[0], my - q[1]), 10) });
				}
			}
			ctx.restore();
			if (ancla && (vivo || hot || transform.k >= 4)) {
				etiquetas.push({
					texto: h.etiqueta,
					x: ancla[0],
					y: ancla[1],
					r,
					color: conAlfa(HIELO, 0.95),
					lados,
					fija: vivo || hot,
					fuente: FUENTE_HIELO,
					espaciado: '0.5px'
				});
			}
		}
	}

	/** Un iceberg de unos píxeles: picos irregulares sobre la línea de flotación. */
	function iceberg(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, color: string) {
		ctx.beginPath();
		ctx.moveTo(x - s, y + s * 0.6);
		ctx.lineTo(x - s * 0.45, y - s * 0.5);
		ctx.lineTo(x - s * 0.1, y - s * 0.15);
		ctx.lineTo(x + s * 0.3, y - s * 0.9);
		ctx.lineTo(x + s, y + s * 0.6);
		ctx.closePath();
		ctx.fillStyle = color;
		ctx.fill();
		ctx.strokeStyle = 'rgba(3, 9, 18, 0.8)';
		ctx.lineWidth = 1;
		ctx.stroke();
	}

	function distanciaASegmento(px: number, py: number, a: [number, number], b: [number, number]): number {
		const dx = b[0] - a[0];
		const dy = b[1] - a[1];
		const l2 = dx * dx + dy * dy;
		const u = l2 ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / l2)) : 0;
		return Math.hypot(px - (a[0] + u * dx), py - (a[1] + u * dy));
	}

	/** Lo navegado hasta ahora como línea de luz: halo ancho tenue + núcleo fino brillante. */
	function pintarNavegado(ctx: CanvasRenderingContext2D, t: number) {
		const pts = estelaHasta(t);
		if (pts.length < 2) return;
		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		ctx.lineCap = 'round';
		ctx.lineJoin = 'round';
		trazar(ctx, pts);
		ctx.strokeStyle = conAlfa(LUZ, 0.12);
		ctx.lineWidth = 7;
		ctx.stroke();
		ctx.strokeStyle = conAlfa(LUZ, 0.85);
		ctx.lineWidth = 1.4;
		ctx.stroke();
		ctx.restore();
	}

	/** Lo que ha navegado cada barco del relato desde que entró en él, tenue y en su color. */
	function pintarTrazos(ctx: CanvasRenderingContext2D, t: number) {
		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		ctx.lineCap = 'round';
		ctx.lineJoin = 'round';
		ctx.lineWidth = 1.2;
		for (const b of BARCOS) {
			if (!enMapa(b, t)) continue;
			const pts = trazoEn(b.derrota, b.desde ?? b.derrota[0].t, t);
			if (pts.length < 2) continue;
			trazar(ctx, pts);
			ctx.strokeStyle = conAlfa(b.color, 0.35);
			ctx.stroke();
		}
		ctx.restore();
	}

	/** Una polilínea lon/lat como trazo en pantalla (solo el path; quien llama pone el estilo). */
	function trazar(ctx: CanvasRenderingContext2D, pts: LonLat[]) {
		ctx.beginPath();
		let primero = true;
		for (const ll of pts) {
			const q = pantalla(ll);
			if (!q) continue;
			if (primero) ctx.moveTo(q[0], q[1]);
			else ctx.lineTo(q[0], q[1]);
			primero = false;
		}
	}

	function pintarPuertos(ctx: CanvasRenderingContext2D, etiquetas: Etiqueta[], obstaculos: Caja[]) {
		for (const p of PUERTOS) {
			const q = pantalla(p.lonLat);
			if (!q) continue;
			const [x, y] = q;
			if (x < -80 || x > width + 80 || y < -20 || y > height + 20) continue;
			const hot = clave(hover) === `puerto:${p.id}`;
			ctx.fillStyle = '#04101f';
			ctx.strokeStyle = p.destino ? 'rgba(207, 238, 255, 0.5)' : hot ? '#8ee0ff' : 'rgba(76, 201, 255, 0.9)';
			ctx.lineWidth = 1.5;
			ctx.beginPath();
			ctx.arc(x, y, hot ? 5 : 4, 0, Math.PI * 2);
			ctx.fill();
			ctx.stroke();
			obstaculos.push([x - 5, y - 5, x + 5, y + 5]);
			etiquetas.push({
				texto: p.nombre,
				x,
				y,
				r: 4,
				color: p.destino ? 'rgba(207, 238, 255, 0.6)' : '#cfeaff',
				// El destino queda pegado al borde del encuadre: su nombre, hacia dentro.
				lados: p.destino ? ['izquierda', 'abajo', 'arriba'] : ['derecha', 'abajo', 'arriba', 'izquierda'],
				fija: true
			});
			dianas.push({ hover: { tipo: 'puerto', puerto: p }, prioridad: 2, d: (mx, my) => cerca(Math.hypot(mx - x, my - y), 12) });
		}
	}

	/**
	 * La estación de Cape Race: un mástil de radio en la punta de Terranova.
	 * Sale desde que el relato es por radio; su nombre, de cerca o mientras el
	 * Titanic trabaja con ella.
	 */
	function pintarCapeRace(ctx: CanvasRenderingContext2D, t: number, actual: Evento | null, etiquetas: Etiqueta[], obstaculos: Caja[]) {
		if (t < AVISOS) return;
		const q = pantalla(CAPE_RACE);
		if (!q) return;
		const [x, y] = q;
		const viva = actual?.radio2?.a === 'cape-race';
		ctx.save();
		ctx.strokeStyle = conAlfa(LUZ, viva ? 0.95 : 0.6);
		ctx.lineWidth = 1.3;
		ctx.lineCap = 'round';
		ctx.beginPath();
		ctx.moveTo(x, y);
		ctx.lineTo(x, y - 9);
		ctx.moveTo(x - 3, y);
		ctx.lineTo(x, y - 6);
		ctx.lineTo(x + 3, y);
		ctx.stroke();
		ctx.beginPath();
		ctx.arc(x, y - 9, 3, -Math.PI * 0.85, -Math.PI * 0.15);
		ctx.stroke();
		ctx.restore();
		obstaculos.push([x - 4, y - 12, x + 4, y + 1]);
		if (viva || transform.k >= 2.5) {
			etiquetas.push({ texto: 'Cape Race', x, y: y - 5, r: 6, color: '#cfeaff', lados: ['derecha', 'abajo', 'izquierda', 'arriba'], fija: viva });
		}
	}

	/** El iceberg: aparece en el choque, y a partir del hundimiento marca el pecio. */
	function pintarPecio(ctx: CanvasRenderingContext2D, t: number, now: number, etiquetas: Etiqueta[], obstaculos: Caja[]) {
		if (t < CHOQUE) return;
		const q = pantalla(PECIO);
		if (!q) return;
		const [x, y] = q;
		const pulso = 0.5 + 0.5 * Math.sin(now / 420);
		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		halo(ctx, x, y, ROJO, 0.28, 26 + pulso * 8);
		ctx.restore();
		if (t < HUNDIMIENTO) return;
		ctx.save();
		ctx.strokeStyle = conAlfa(ROJO, 0.9);
		ctx.lineWidth = 1.5;
		ctx.lineCap = 'round';
		ctx.beginPath();
		ctx.moveTo(x - 5, y - 5);
		ctx.lineTo(x + 5, y + 5);
		ctx.moveTo(x + 5, y - 5);
		ctx.lineTo(x - 5, y + 5);
		ctx.stroke();
		ctx.strokeStyle = conAlfa(ROJO, 0.35 + pulso * 0.3);
		ctx.beginPath();
		ctx.arc(x, y, 11 + pulso * 3, 0, Math.PI * 2);
		ctx.stroke();
		ctx.restore();
		obstaculos.push([x - 7, y - 7, x + 7, y + 7]);
		etiquetas.push({ texto: 'PECIO', x, y, r: 12, color: conAlfa(ROJO, 0.9), lados: ['derecha', 'abajo', 'izquierda', 'arriba'], fija: true, espaciado: '2px' });
	}

	/** Un extremo de un mensaje por radio, en pantalla: el Titanic o un barco que esté en el mapa. */
	function extremo(id: string, t: number): [number, number] | null {
		if (id === 'cape-race') return pantalla(CAPE_RACE);
		if (id === 'titanic') return t < HUNDIMIENTO ? pantalla(posicion(t)) : null;
		const b = BARCO[id];
		return b && enMapa(b, t) ? pantalla(posicionEn(b.derrota, t)) : null;
	}

	const colorDe = (id: string) => (id === 'titanic' ? '#ffffff' : (BARCO[id]?.color ?? HIELO));

	/**
	 * La radio, solo mientras el reloj se detiene a leer el hecho. Con los dos
	 * extremos en el mapa, un enlace de rayas que corre del que llama al que
	 * escucha. Si quien llama no está en el mapa (su posición no quedó
	 * registrada), la señal llega en anillos que se cierran sobre quien la
	 * recibe. Sin destinatario es una llamada a todos, el CQD: anillos rojos que
	 * se abren.
	 */
	function pintarRadio(ctx: CanvasRenderingContext2D, radio: { de: string; a?: string }, t: number, now: number) {
		const l = reloj.lectura;
		const env = Math.min(1, l / 0.12) * Math.min(1, (1 - l) / 0.25);
		if (env <= 0) return;
		const de = extremo(radio.de, t);
		const a = radio.a ? extremo(radio.a, t) : null;
		const color = colorDe(radio.de);
		const fase = (now / 1100) % 1;
		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		if (de && a) {
			ctx.setLineDash([5, 6]);
			ctx.lineDashOffset = -now / 25;
			ctx.strokeStyle = conAlfa(color, 0.75 * env);
			ctx.lineWidth = 1.4;
			ctx.beginPath();
			ctx.moveTo(de[0], de[1]);
			ctx.lineTo(a[0], a[1]);
			ctx.stroke();
			ctx.setLineDash([]);
			anillos(ctx, de, color, env, fase, 30, false);
		} else if (a) {
			anillos(ctx, a, color, env, fase, 44, true);
		} else if (de) {
			anillos(ctx, de, radio.a ? color : ROJO, env, fase, radio.a ? 30 : 70, false);
		}
		ctx.restore();
	}

	/** Tres anillos desfasados que se abren desde un punto, o se cierran sobre él (`hacia`). */
	function anillos(
		ctx: CanvasRenderingContext2D,
		[x, y]: [number, number],
		color: string,
		env: number,
		fase: number,
		alcance: number,
		hacia: boolean
	) {
		ctx.lineWidth = 1.2;
		for (let i = 0; i < 3; i++) {
			const u = (fase + i / 3) % 1;
			const r = 6 + (hacia ? 1 - u : u) * alcance;
			ctx.strokeStyle = conAlfa(color, env * 0.7 * (hacia ? u : 1 - u));
			ctx.beginPath();
			ctx.arc(x, y, r, 0, Math.PI * 2);
			ctx.stroke();
		}
	}

	function halo(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, a: number, r: number) {
		const g = ctx.createRadialGradient(x, y, 0, x, y, r);
		g.addColorStop(0, conAlfa(color, a));
		g.addColorStop(1, conAlfa(color, 0));
		ctx.fillStyle = g;
		ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
	}

	/**
	 * La estela: los últimos `px` píxeles de su derrota, de nada a la popa. Se
	 * suma como luz, así que quien llama ya puso el modo 'lighter'.
	 */
	function estela(
		ctx: CanvasRenderingContext2D,
		puntos: Punto[],
		t: number,
		hx: number,
		hy: number,
		color: string,
		alfa: number,
		px: number,
		grosor: number
	) {
		const kn = nudosEn(puntos, t);
		if (kn <= 0.5 || !projection) return;
		const pxKm = (transform.k * projection.scale()) / 6371;
		const minutos = (px / pxKm / NMI_KM / kn) * 60;
		const pts = trazoEn(puntos, t - minutos, t);
		if (pts.length < 2) return;
		const q0 = pantalla(pts[0]);
		if (!q0) return;
		const g = ctx.createLinearGradient(q0[0], q0[1], hx, hy);
		g.addColorStop(0, conAlfa(color, 0));
		g.addColorStop(1, conAlfa(color, alfa));
		ctx.strokeStyle = g;
		ctx.lineWidth = grosor;
		ctx.lineCap = 'round';
		ctx.lineJoin = 'round';
		trazar(ctx, pts);
		ctx.stroke();
	}

	/** Un casco visto desde arriba, centrado en (x, y), con la proa hacia `rumbo`. */
	function casco(
		ctx: CanvasRenderingContext2D,
		x: number,
		y: number,
		rumbo: number,
		L: number,
		color: string,
		o: { chimeneas?: number; escora?: number; alfa?: number } = {}
	) {
		const W = L * 0.36;
		ctx.save();
		ctx.translate(x, y);
		ctx.rotate(rumbo + (o.escora ?? 0));
		ctx.globalAlpha = o.alfa ?? 1;
		ctx.beginPath();
		ctx.moveTo(L * 0.5, 0);
		ctx.lineTo(L * 0.2, -W / 2);
		ctx.lineTo(-L * 0.5, -W / 2);
		ctx.lineTo(-L * 0.5, W / 2);
		ctx.lineTo(L * 0.2, W / 2);
		ctx.closePath();
		ctx.fillStyle = color;
		ctx.fill();
		ctx.strokeStyle = 'rgba(3, 9, 18, 0.92)';
		ctx.lineWidth = 1;
		ctx.stroke();
		if (o.chimeneas) {
			// Las chimeneas del Titanic, de color ante, como manchas sobre el casco.
			ctx.fillStyle = '#e3b36a';
			for (let i = 0; i < o.chimeneas; i++) {
				ctx.fillRect(L * 0.28 - i * L * 0.19 - L * 0.05, -W * 0.18, L * 0.1, W * 0.36);
			}
		} else {
			// El puente, una mancha oscura a media eslora.
			ctx.fillStyle = 'rgba(3, 9, 18, 0.5)';
			ctx.fillRect(-L * 0.12, -W * 0.22, L * 0.16, W * 0.44);
		}
		ctx.restore();
	}

	/** Los otros barcos del relato que están en el mapa; los del hecho actual, resaltados y con nombre. */
	function pintarBarcos(
		ctx: CanvasRenderingContext2D,
		t: number,
		actual: Evento | null,
		now: number,
		etiquetas: Etiqueta[],
		obstaculos: Caja[]
	) {
		const enElHecho = new Set(actual?.barcos ?? []);
		const escala = escalaCasco();
		for (const b of BARCOS) {
			if (!enMapa(b, t)) continue;
			const q = pantalla(posicionEn(b.derrota, t));
			if (!q) continue;
			const [x, y] = q;
			if (x < -60 || x > width + 60 || y < -60 || y > height + 60) continue;
			const sel = enElHecho.has(b.id);
			const hot = clave(hover) === `barco:${b.id}`;
			const L = CASCO_PX * 0.82 * escala * (sel || hot ? 1.15 : 1);
			ctx.save();
			ctx.globalCompositeOperation = 'lighter';
			estela(ctx, b.derrota, t, x, y, b.color, 0.45, 40, 2);
			halo(ctx, x, y, b.color, sel || hot ? 0.5 : 0.28, 13);
			ctx.restore();
			casco(ctx, x, y, rumboPantalla(b.derrota, t), L, b.color);
			const aro = Math.max(9, L * 0.8);
			if (sel) {
				ctx.save();
				ctx.strokeStyle = conAlfa(b.color, 0.7);
				ctx.lineWidth = 1.2;
				ctx.beginPath();
				ctx.arc(x, y, aro + Math.sin(now / 300) * 1.5, 0, Math.PI * 2);
				ctx.stroke();
				ctx.restore();
			}
			obstaculos.push([x - L * 0.55, y - L * 0.55, x + L * 0.55, y + L * 0.55]);
			if (sel || hot || transform.k >= 2.5) {
				etiquetas.push({
					texto: b.nombre,
					x,
					y,
					r: sel ? aro + 2 : L * 0.55,
					color: b.color,
					lados: LADOS[b.id] ?? LADOS_COMUNES,
					fija: sel || hot
				});
			}
			dianas.push({ hover: { tipo: 'barco', barco: b }, prioridad: 3, d: (mx, my) => cerca(Math.hypot(mx - x, my - y), 14) });
		}
	}

	/** El Titanic: casco con proa hacia donde va, halo, estela que se apaga hacia atrás. */
	function pintarTitanic(ctx: CanvasRenderingContext2D, t: number, now: number, etiquetas: Etiqueta[], obstaculos: Caja[]) {
		if (t >= HUNDIMIENTO) return;
		const q = pantalla(posicion(t));
		if (!q) return;
		const [hx, hy] = q;
		const hundiendose = t >= CHOQUE;
		const color = hundiendose ? ROJO : '#ffffff';
		const hot = hover?.tipo === 'titanic';

		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		if (!hundiendose) estela(ctx, DERROTA, t, hx, hy, LUZ, 0.55, 60, 2.6);
		halo(ctx, hx, hy, color, hot ? 0.6 : 0.4, 16);
		ctx.restore();

		const L = CASCO_PX * escalaCasco() * (hot ? 1.2 : 1);
		// Hundiéndose: la proa baja y el casco se inclina y se apaga.
		const u = hundiendose ? (t - CHOQUE) / (HUNDIMIENTO - CHOQUE) : 0;
		casco(ctx, hx, hy, rumboPantalla(DERROTA, t), L, color, { chimeneas: 4, escora: -u * 0.35, alfa: 1 - u * 0.5 });

		const aro = Math.max(10, L * 0.8);
		ctx.save();
		ctx.strokeStyle = conAlfa(color, 0.7);
		ctx.lineWidth = 1.2;
		ctx.beginPath();
		ctx.arc(hx, hy, aro + Math.sin(now / 300) * 1.5, 0, Math.PI * 2);
		ctx.stroke();
		ctx.restore();

		obstaculos.push([hx - aro, hy - aro, hx + aro, hy + aro]);
		etiquetas.push({
			texto: 'TITANIC',
			x: hx,
			y: hy,
			r: aro + 2,
			color: hundiendose ? conAlfa(ROJO, 0.95) : '#e9f3ff',
			lados: LADOS.titanic,
			fija: true,
			espaciado: '2px'
		});
		dianas.push({ hover: { tipo: 'titanic' }, prioridad: 4, d: (mx, my) => cerca(Math.hypot(mx - hx, my - hy), 16) });
	}

	// ---- nombres ----------------------------------------------------------------

	/**
	 * Coloca los nombres: primero los fijos, cada uno en el primero de sus
	 * lados que no pise ni a otro nombre ni a una marca ni se salga de la
	 * pantalla. Un fijo sin hueco va a su lado preferido igual; uno opcional
	 * sin hueco no se pone.
	 */
	function colocar(ctx: CanvasRenderingContext2D, etiquetas: Etiqueta[], obstaculos: Caja[]) {
		const puestas: Caja[] = [...obstaculos];
		const pisa = (c: Caja) => puestas.some((p) => c[0] < p[2] && c[2] > p[0] && c[1] < p[3] && c[3] > p[1]);
		const fuera = (c: Caja) => c[0] < 4 || c[2] > width - 4 || c[1] < 4 || c[3] > height - 4;
		ctx.save();
		ctx.lineJoin = 'round';
		for (const e of [...etiquetas].sort((a, b) => Number(b.fija) - Number(a.fija))) {
			ctx.font = e.fuente ?? FUENTE;
			ctx.letterSpacing = e.espaciado ?? '1px';
			const w = ctx.measureText(e.texto).width;
			let sitio: Sitio | null = null;
			for (const lado of e.lados) {
				const s = sitioDe(e, lado, w);
				if (!pisa(s.caja) && !fuera(s.caja)) {
					sitio = s;
					break;
				}
			}
			if (!sitio && e.fija) sitio = sitioDe(e, e.lados[0], w);
			if (!sitio) continue;
			puestas.push(sitio.caja);
			ctx.textAlign = sitio.align;
			ctx.strokeStyle = 'rgba(3, 9, 18, 0.85)';
			ctx.lineWidth = 3;
			ctx.strokeText(e.texto, sitio.x, sitio.y);
			ctx.fillStyle = e.color;
			ctx.fillText(e.texto, sitio.x, sitio.y);
		}
		ctx.restore();
	}

	type Sitio = { x: number; y: number; align: CanvasTextAlign; caja: Caja };

	/** Dónde va un nombre de ancho `w` a un lado de su marca: el ancla del texto y la caja que ocupa. */
	function sitioDe(e: Etiqueta, lado: Lado, w: number): Sitio {
		const g = e.r + 5;
		switch (lado) {
			case 'derecha':
				return { x: e.x + g, y: e.y + 3.5, align: 'left', caja: [e.x + g - 2, e.y - 7, e.x + g + w + 2, e.y + 6] };
			case 'izquierda':
				return { x: e.x - g, y: e.y + 3.5, align: 'right', caja: [e.x - g - w - 2, e.y - 7, e.x - g + 2, e.y + 6] };
			case 'arriba':
				return { x: e.x, y: e.y - g - 1, align: 'center', caja: [e.x - w / 2 - 2, e.y - g - 11, e.x + w / 2 + 2, e.y - g + 1] };
			case 'abajo':
				return { x: e.x, y: e.y + g + 8, align: 'center', caja: [e.x - w / 2 - 2, e.y + g - 2, e.x + w / 2 + 2, e.y + g + 10] };
		}
	}

	// ---- puntero ----------------------------------------------------------------

	function onPointerMove(event: PointerEvent) {
		if (!canvas || event.buttons) return;
		const rect = canvas.getBoundingClientRect();
		const mx = event.clientX - rect.left;
		const my = event.clientY - rect.top;
		pointer = { x: event.clientX, y: event.clientY };
		let mejor: Hover | null = null;
		let puntaje = Infinity;
		for (const d of dianas) {
			const dist = d.d(mx, my);
			if (dist === Infinity) continue;
			const p = dist - d.prioridad * 3;
			if (p < puntaje) {
				puntaje = p;
				mejor = d.hover;
			}
		}
		if (clave(mejor) !== clave(hover)) {
			hover = mejor;
			requestDraw();
		}
	}

	function onPointerLeave() {
		if (!hover) return;
		hover = null;
		requestDraw();
	}

	function onClick() {
		const h = hover;
		if (!h) return;
		if (h.tipo === 'titanic') {
			seguirBarco();
			return;
		}
		const t = reloj.t;
		if (h.tipo === 'barco') {
			if (enMapa(h.barco, t)) encuadrar([posicionEn(h.barco.derrota, t)]);
		} else if (h.tipo === 'puerto') encuadrar([h.puerto.lonLat]);
		else encuadrar(puntosDelHielo(h.evento.hielo));
	}

	// ---- ciclo de vida -----------------------------------------------------------

	$effect(() => {
		if (!host || !canvas) return;
		const observer = new ResizeObserver(() => {
			const centre = viewCentre();
			const rect = host!.getBoundingClientRect();
			dpr = Math.min(window.devicePixelRatio || 1, 2);
			width = Math.max(1, Math.round(rect.width));
			height = Math.max(1, Math.round(rect.height));
			canvas!.width = Math.round(width * dpr);
			canvas!.height = Math.round(height * dpr);
			canvas!.style.width = `${width}px`;
			canvas!.style.height = `${height}px`;
			rebuild();
			if (transform.k > 1) lookAt(centre, transform.k);
			draw();
		});
		observer.observe(host);
		return () => observer.disconnect();
	});

	$effect(() => {
		let cancelled = false;
		loadWorld('50m').then((w) => {
			if (cancelled) return;
			world = w;
			bakeStatic();
			requestDraw();
		});
		return () => {
			cancelled = true;
		};
	});

	$effect(() => {
		if (!canvas) return;
		zoomBehaviour = d3zoom<HTMLCanvasElement, unknown>()
			.scaleExtent([1, 48])
			.filter((event: MouseEvent) => {
				if (event.type === 'mousedown' || event.type === 'touchstart') {
					vuelo = null;
					siguiendo = false;
				}
				return (!event.ctrlKey || event.type === 'wheel') && !event.button;
			})
			.on('zoom', (event) => {
				transform = event.transform;
				requestDraw();
			});
		const selection = select(canvas);
		selection.call(zoomBehaviour);
		untrack(() => zoomBehaviour?.translateExtent(worldBounds));
		return () => {
			selection.on('.zoom', null);
			zoomBehaviour = null;
		};
	});

	$effect(() => reloj.attach());

	$effect(() => {
		// Cualquier cambio del reloj (un salto, un tick, la velocidad) repinta.
		reloj.t;
		reloj.velocidad;
		requestDraw();
	});

	$effect(() => {
		// Los paneles piden encuadres («Ver en el mapa» en la bitácora).
		const pedido = camara.pedido;
		if (pedido) untrack(() => encuadrar(pedido.puntos));
	});

	$effect(() => () => {
		if (frame) cancelAnimationFrame(frame);
	});

	const linea = $derived.by(() => {
		const t = reloj.t;
		const h = hover;
		if (h?.tipo === 'titanic') {
			if (t >= CHOQUE) return 'Parado. Hundiéndose.';
			const v = nudos(t);
			return v > 0.5 ? `${v.toFixed(1)} nudos · ${millas(t).toFixed(0)} millas recorridas` : 'Parado';
		}
		if (h?.tipo === 'barco' && enMapa(h.barco, t)) {
			const v = nudosEn(h.barco.derrota, t);
			return v > 0.5 ? `${v.toFixed(1)} nudos` : 'Parado';
		}
		return '';
	});
</script>

<svelte:window bind:innerWidth />

<div class="host" bind:this={host}>
	<canvas
		bind:this={canvas}
		class:pointing={hover !== null}
		onpointermove={onPointerMove}
		onpointerleave={onPointerLeave}
		onclick={onClick}
	></canvas>
</div>

{#if hover}
	<div class="tip panel" class:flip={pointer.x > innerWidth - 300} style:left="{pointer.x}px" style:top="{pointer.y}px">
		{#if hover.tipo === 'titanic'}
			<span class="label tip-kind">RMS Titanic · {horaCorta(reloj.t)}</span>
			<strong>Titanic</strong>
			<span class="tip-sub">{linea}</span>
		{:else if hover.tipo === 'barco'}
			<span class="label tip-kind" style:color={hover.barco.color}>{hover.barco.naviera} · {horaCorta(reloj.t)}</span>
			<strong>{hover.barco.nombre}</strong>
			<span class="tip-sub">{linea}</span>
			<span class="tip-sub tip-papel">{hover.barco.papel}</span>
		{:else if hover.tipo === 'puerto'}
			<span class="label tip-kind">{hover.puerto.destino ? 'Destino' : 'Escala'} · {hover.puerto.pais}</span>
			<strong>{hover.puerto.nombre}</strong>
			<span class="tip-sub">{hover.puerto.nota}</span>
		{:else}
			<span class="label tip-kind" style:color={HIELO}>Aviso de hielo · {horaCorta(hover.evento.t)}</span>
			<strong>{hover.evento.titulo}</strong>
			<span class="tip-sub">{hover.evento.detalle}</span>
		{/if}
	</div>
{/if}

<div class="tools panel">
	<button
		class="ctl"
		aria-pressed={camaraSola}
		onclick={alternarCamaraSola}
		title="La cámara se acerca sola en la salida de Southampton y, desde el primer aviso de hielo, baja por etapas hasta el escenario del hundimiento"
	>
		Cámara automática
	</button>
	<button class="ctl" aria-pressed={siguiendo} onclick={seguirBarco}>Seguir al barco</button>
	<span class="sep"></span>
	<span class="label mono">{transform.k.toFixed(1)}×</span>
	<button class="ctl" onclick={reencuadrar}>Reencuadrar</button>
</div>

<style>
	.host {
		position: fixed;
		inset: 0;
	}

	canvas {
		display: block;
		cursor: grab;
		touch-action: none;
	}

	canvas.pointing {
		cursor: pointer;
	}

	canvas:active {
		cursor: grabbing;
	}

	.tip {
		position: fixed;
		z-index: 35;
		pointer-events: none;
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
		padding: 0.5rem 0.7rem;
		min-width: 9rem;
		max-width: 18rem;
		background: var(--glass-strong);
		transform: translate(16px, 14px);
	}

	.tip.flip {
		transform: translate(calc(-100% - 16px), 14px);
	}

	.tip-kind {
		color: var(--accent);
	}

	.tip strong {
		font-size: 0.92rem;
		font-weight: 600;
	}

	.tip-sub {
		font-size: 0.72rem;
		line-height: 1.35;
		color: var(--muted);
	}

	.tip-papel {
		margin-top: 0.15rem;
	}

	.tools {
		position: fixed;
		right: 1rem;
		bottom: 1rem;
		z-index: 30;
		display: flex;
		align-items: center;
		gap: 0.4rem;
		padding: 0.45rem 0.6rem;
	}

	.tools .ctl {
		padding: 0.3rem 0.6rem;
		font-size: 0.72rem;
	}

	.sep {
		width: 1px;
		align-self: stretch;
		background: var(--line);
		margin: 0 0.25rem;
	}
</style>
