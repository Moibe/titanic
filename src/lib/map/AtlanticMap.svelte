<script lang="ts">
	import { geoGraticule10, geoMercator, geoPath } from 'd3-geo';
	import type { GeoPath, GeoProjection } from 'd3-geo';
	import { select } from 'd3-selection';
	import { zoom as d3zoom, zoomIdentity, type ZoomTransform } from 'd3-zoom';
	import { untrack } from 'svelte';
	import type { Polygon } from 'geojson';
	import type { LonLat } from '#lib/domain/geo.ts';
	import {
		CHOQUE,
		DERROTA_COMPLETA,
		HUNDIMIENTO,
		PECIO,
		PUERTOS,
		RUTA_PREVISTA,
		estelaHasta,
		horaCorta,
		millas,
		nudos,
		posicion,
		type Puerto
	} from '#lib/domain/viaje.ts';
	import { reloj } from '#lib/state/reloj.svelte.ts';
	import { loadWorld, type WorldGeometry } from './world';

	/**
	 * El Atlántico Norte en Canvas 2D, vectorial a devicePixelRatio: costas,
	 * retícula y la derrota completa horneadas en `Path2D` una sola vez en
	 * espacio proyectado; el transform de d3-zoom va al contexto, no a la
	 * proyección. Por encima, por frame y en espacio de pantalla: el tramo
	 * navegado hasta la hora del reloj (línea de luz), el barco y su estela.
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

	let hoverPuerto = $state.raw<Puerto | null>(null);
	let hoverBarco = $state(false);
	let pointer = $state({ x: 0, y: 0 });
	let innerWidth = $state(0);
	/** Dónde quedó cada marca esta vuelta, en pantalla, para el hover. */
	let marcas: { puerto: Puerto; x: number; y: number }[] = [];
	let barcoXY: [number, number] | null = null;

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

	// ---- cámara ----------------------------------------------------------------

	type Vuelo = { from: [number, number, number]; to: [number, number, number]; start: number };
	let vuelo: Vuelo | null = null;
	const VUELO_MS = 1000;
	let siguiendo = $state(false);

	function volarA(lonLat: LonLat, k: number) {
		const p = projection?.(lonLat);
		if (!p) return;
		vuelo = {
			from: [transform.invertX(width / 2), transform.invertY(height / 2), transform.k],
			to: [p[0], p[1], k],
			start: performance.now()
		};
		requestDraw();
	}

	function pasoCamara(now: number) {
		if (!vuelo || !canvas || !zoomBehaviour) return;
		const u = Math.max(0, Math.min(1, (now - vuelo.start) / VUELO_MS));
		const e = u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2;
		const [fx, fy, fk] = vuelo.from;
		const [tx, ty, tk] = vuelo.to;
		const k = Math.exp(Math.log(fk) + (Math.log(tk) - Math.log(fk)) * e);
		const next = zoomIdentity
			.translate(width / 2 - k * (fx + (tx - fx) * e), height / 2 - k * (fy + (ty - fy) * e))
			.scale(k);
		select(canvas).call(zoomBehaviour.transform, next);
		if (u >= 1) vuelo = null;
	}

	function seguir() {
		if (vuelo || !siguiendo || !canvas || !zoomBehaviour || !projection) return;
		const p = projection(posicion(reloj.t));
		if (!p) return;
		const k = transform.k;
		select(canvas).call(zoomBehaviour.transform, zoomIdentity.translate(width / 2 - k * p[0], height / 2 - k * p[1]).scale(k));
	}

	export function seguirBarco() {
		siguiendo = true;
		volarA(posicion(reloj.t), Math.max(transform.k, 3));
	}

	export function reencuadrar() {
		siguiendo = false;
		if (!canvas || !zoomBehaviour || !width) return;
		// El vuelo de vuelta al encuadre: el centro de pantalla a zoom 1, en espacio de ruta.
		vuelo = {
			from: [transform.invertX(width / 2), transform.invertY(height / 2), transform.k],
			to: [width / 2, height / 2, 1],
			start: performance.now()
		};
		requestDraw();
	}

	// ---- dibujo ---------------------------------------------------------------

	const animando = () => !!vuelo || reloj.corriendo || siguiendo;

	function requestDraw() {
		if (frame) return;
		frame = requestAnimationFrame((now) => {
			frame = 0;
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

	const LUZ = '#cfeeff';
	const HIELO = '#ff6b6b';

	function draw(now = performance.now()) {
		const ctx = canvas?.getContext('2d');
		if (!ctx || !projection) return;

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

		pintarNavegado(ctx);
		pintarPuertos(ctx);
		pintarHielo(ctx, now);
		pintarBarco(ctx, now);
	}

	/** Lo navegado hasta ahora como línea de luz: halo ancho tenue + núcleo fino brillante. */
	function pintarNavegado(ctx: CanvasRenderingContext2D) {
		if (!projection) return;
		const pts = estelaHasta(reloj.t);
		if (pts.length < 2) return;
		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		ctx.lineCap = 'round';
		ctx.lineJoin = 'round';
		ctx.beginPath();
		pts.forEach((ll: LonLat, i: number) => {
			const q = projection!(ll);
			if (!q) return;
			const x = transform.applyX(q[0]);
			const y = transform.applyY(q[1]);
			if (i) ctx.lineTo(x, y);
			else ctx.moveTo(x, y);
		});
		ctx.strokeStyle = conAlfa(LUZ, 0.12);
		ctx.lineWidth = 7;
		ctx.stroke();
		ctx.strokeStyle = conAlfa(LUZ, 0.85);
		ctx.lineWidth = 1.4;
		ctx.stroke();
		ctx.restore();
	}

	function pintarPuertos(ctx: CanvasRenderingContext2D) {
		marcas = [];
		if (!projection) return;
		ctx.save();
		ctx.font = '600 10px Inter, "Segoe UI", system-ui, sans-serif';
		ctx.letterSpacing = '1px';
		ctx.lineJoin = 'round';
		for (const p of PUERTOS) {
			const q = projection(p.lonLat);
			if (!q) continue;
			const x = transform.applyX(q[0]);
			const y = transform.applyY(q[1]);
			if (x < -80 || x > width + 80 || y < -20 || y > height + 20) continue;
			marcas.push({ puerto: p, x, y });
			const hot = hoverPuerto?.id === p.id;
			ctx.fillStyle = '#04101f';
			ctx.strokeStyle = p.destino ? 'rgba(207, 238, 255, 0.5)' : hot ? '#8ee0ff' : 'rgba(76, 201, 255, 0.9)';
			ctx.lineWidth = 1.5;
			ctx.beginPath();
			ctx.arc(x, y, hot ? 5 : 4, 0, Math.PI * 2);
			ctx.fill();
			ctx.stroke();
			// Etiqueta a la izquierda para el destino (pegado al borde del encuadre), a la derecha para el resto.
			ctx.textAlign = p.destino ? 'right' : 'left';
			const tx = p.destino ? x - 8 : x + 8;
			ctx.strokeStyle = 'rgba(3, 9, 18, 0.85)';
			ctx.lineWidth = 3;
			ctx.strokeText(p.nombre, tx, y + 3.5);
			ctx.fillStyle = p.destino ? 'rgba(207, 238, 255, 0.6)' : '#cfeaff';
			ctx.fillText(p.nombre, tx, y + 3.5);
		}
		ctx.restore();
	}

	/** El iceberg: aparece en el choque, y a partir del hundimiento marca el pecio. */
	function pintarHielo(ctx: CanvasRenderingContext2D, now: number) {
		if (!projection || reloj.t < CHOQUE) return;
		const q = projection(PECIO);
		if (!q) return;
		const x = transform.applyX(q[0]);
		const y = transform.applyY(q[1]);
		const pulso = 0.5 + 0.5 * Math.sin(now / 420);
		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		const glow = ctx.createRadialGradient(x, y, 0, x, y, 26 + pulso * 8);
		glow.addColorStop(0, conAlfa(HIELO, 0.28));
		glow.addColorStop(1, conAlfa(HIELO, 0));
		ctx.fillStyle = glow;
		ctx.fillRect(x - 40, y - 40, 80, 80);
		ctx.restore();
		if (reloj.t >= HUNDIMIENTO) {
			ctx.save();
			ctx.strokeStyle = conAlfa(HIELO, 0.9);
			ctx.lineWidth = 1.5;
			ctx.lineCap = 'round';
			ctx.beginPath();
			ctx.moveTo(x - 5, y - 5);
			ctx.lineTo(x + 5, y + 5);
			ctx.moveTo(x + 5, y - 5);
			ctx.lineTo(x - 5, y + 5);
			ctx.stroke();
			ctx.strokeStyle = conAlfa(HIELO, 0.35 + pulso * 0.3);
			ctx.beginPath();
			ctx.arc(x, y, 11 + pulso * 3, 0, Math.PI * 2);
			ctx.stroke();
			ctx.font = '600 10px Inter, "Segoe UI", system-ui, sans-serif';
			ctx.letterSpacing = '2px';
			ctx.lineJoin = 'round';
			ctx.strokeStyle = 'rgba(3, 9, 18, 0.85)';
			ctx.lineWidth = 3;
			ctx.strokeText('PECIO', x + 16, y + 3.5);
			ctx.fillStyle = conAlfa(HIELO, 0.9);
			ctx.fillText('PECIO', x + 16, y + 3.5);
			ctx.restore();
		}
	}

	const CASCO_PX = 11;
	const ESTELA_PX = 60;

	/** El Titanic: casco con proa hacia donde va, halo, estela que se apaga hacia atrás. */
	function pintarBarco(ctx: CanvasRenderingContext2D, now: number) {
		barcoXY = null;
		if (!projection) return;
		const t = reloj.t;
		if (t >= HUNDIMIENTO) return;
		const head = projection(posicion(t));
		if (!head) return;
		const hx = transform.applyX(head[0]);
		const hy = transform.applyY(head[1]);
		barcoXY = [hx, hy];

		// Rumbo: de un punto un poco atrás al actual.
		const atras = projection(posicion(Math.max(0, t - 10)));
		const adelante = projection(posicion(t + 10));
		let rumbo = 0;
		if (atras && adelante) rumbo = Math.atan2(adelante[1] - atras[1], adelante[0] - atras[0]);

		const hundiendose = t >= CHOQUE;
		const color = hundiendose ? HIELO : '#ffffff';

		ctx.save();
		ctx.globalCompositeOperation = 'lighter';
		// Estela: los últimos minutos, en pantalla.
		if (!hundiendose) {
			const pxKm = (transform.k * projection.scale()) / 6371;
			const kmEstela = ESTELA_PX / pxKm;
			const nudosAhora = nudos(t);
			const minEstela = nudosAhora > 0 ? (kmEstela / 1.852 / nudosAhora) * 60 : 0;
			if (minEstela > 0) {
				const n = 14;
				ctx.lineCap = 'round';
				ctx.lineJoin = 'round';
				const q0 = projection(posicion(t - minEstela));
				if (q0) {
					const g = ctx.createLinearGradient(transform.applyX(q0[0]), transform.applyY(q0[1]), hx, hy);
					g.addColorStop(0, conAlfa(LUZ, 0));
					g.addColorStop(1, conAlfa(LUZ, 0.55));
					ctx.strokeStyle = g;
					ctx.lineWidth = 2.6;
					ctx.beginPath();
					for (let i = 0; i <= n; i++) {
						const q = projection(posicion(t - minEstela + (minEstela * i) / n));
						if (!q) continue;
						const x = transform.applyX(q[0]);
						const y = transform.applyY(q[1]);
						if (i) ctx.lineTo(x, y);
						else ctx.moveTo(x, y);
					}
					ctx.stroke();
				}
			}
		}
		const glow = ctx.createRadialGradient(hx, hy, 0, hx, hy, 16);
		glow.addColorStop(0, conAlfa(color, hoverBarco ? 0.6 : 0.4));
		glow.addColorStop(1, conAlfa(color, 0));
		ctx.fillStyle = glow;
		ctx.fillRect(hx - 16, hy - 16, 32, 32);
		ctx.restore();

		const L = CASCO_PX * Math.min(1.8, 0.9 + 0.14 * Math.sqrt(transform.k)) * (hoverBarco ? 1.2 : 1);
		const W = L * 0.36;
		ctx.save();
		ctx.translate(hx, hy);
		ctx.rotate(rumbo);
		if (hundiendose) {
			// Proa hundida: el casco se inclina y se apaga.
			const u = (t - CHOQUE) / (HUNDIMIENTO - CHOQUE);
			ctx.rotate(-u * 0.35);
			ctx.globalAlpha = 1 - u * 0.5;
		}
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
		// Cuatro chimeneas, de color ante, como manchas sobre el casco.
		ctx.fillStyle = '#e3b36a';
		for (let i = 0; i < 4; i++) {
			ctx.fillRect(L * 0.28 - i * L * 0.19 - L * 0.05, -W * 0.18, L * 0.1, W * 0.36);
		}
		ctx.restore();

		ctx.save();
		ctx.strokeStyle = conAlfa(color, 0.7);
		ctx.lineWidth = 1.2;
		ctx.beginPath();
		ctx.arc(hx, hy, Math.max(10, L * 0.8) + Math.sin(now / 300) * 1.5, 0, Math.PI * 2);
		ctx.stroke();
		ctx.restore();
	}

	// ---- puntero ----------------------------------------------------------------

	function onPointerMove(event: PointerEvent) {
		if (!canvas || event.buttons) return;
		const rect = canvas.getBoundingClientRect();
		const mx = event.clientX - rect.left;
		const my = event.clientY - rect.top;
		pointer = { x: event.clientX, y: event.clientY };
		let puerto: Puerto | null = null;
		let mejor = 12;
		for (const m of marcas) {
			const d = Math.hypot(m.x - mx, m.y - my);
			if (d < mejor) {
				mejor = d;
				puerto = m.puerto;
			}
		}
		const barco = !!barcoXY && Math.hypot(barcoXY[0] - mx, barcoXY[1] - my) < 16;
		if (puerto !== hoverPuerto || barco !== hoverBarco) {
			hoverPuerto = puerto;
			hoverBarco = barco;
			requestDraw();
		}
	}

	function onPointerLeave() {
		if (!hoverPuerto && !hoverBarco) return;
		hoverPuerto = null;
		hoverBarco = false;
		requestDraw();
	}

	function onClick() {
		if (hoverBarco) seguirBarco();
		else if (hoverPuerto) {
			siguiendo = false;
			volarA(hoverPuerto.lonLat, Math.max(transform.k, 4));
		}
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

	$effect(() => () => {
		if (frame) cancelAnimationFrame(frame);
	});

	const lineaBarco = $derived.by(() => {
		const t = reloj.t;
		if (t >= CHOQUE) return 'Parado. Hundiéndose.';
		const v = nudos(t);
		return v > 0.5 ? `${v.toFixed(1)} nudos · ${millas(t).toFixed(0)} millas recorridas` : 'Fondeado';
	});
</script>

<svelte:window bind:innerWidth />

<div class="host" bind:this={host}>
	<canvas
		bind:this={canvas}
		class:pointing={hoverPuerto !== null || hoverBarco}
		onpointermove={onPointerMove}
		onpointerleave={onPointerLeave}
		onclick={onClick}
	></canvas>
</div>

{#if hoverBarco || hoverPuerto}
	<div class="tip panel" class:flip={pointer.x > innerWidth - 280} style:left="{pointer.x}px" style:top="{pointer.y}px">
		{#if hoverBarco}
			<span class="label tip-kind">RMS Titanic · {horaCorta(reloj.t)}</span>
			<strong>Titanic</strong>
			<span class="tip-sub">{lineaBarco}</span>
		{:else if hoverPuerto}
			<span class="label tip-kind">{hoverPuerto.destino ? 'Destino' : 'Escala'} · {hoverPuerto.pais}</span>
			<strong>{hoverPuerto.nombre}</strong>
			<span class="tip-sub">{hoverPuerto.nota}</span>
		{/if}
	</div>
{/if}

<div class="tools panel">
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
		max-width: 17rem;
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
		color: var(--muted);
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
