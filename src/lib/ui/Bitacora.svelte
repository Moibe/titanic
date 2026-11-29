<script lang="ts">
	import { BARCO, puntosDelHecho } from '#lib/domain/barcos.ts';
	import { COLOR_CLASE, EVENTOS, fechaDe, horaCorta, indiceEn, type Evento } from '#lib/domain/viaje.ts';
	import { camara } from '#lib/state/camara.svelte.ts';
	import { reloj } from '#lib/state/reloj.svelte.ts';

	/**
	 * La bitácora: todo lo que pasó, en orden. Lo ya ocurrido se ve encendido,
	 * lo que viene apagado; el último hecho caído es el actual y se queda
	 * abierto con su detalle y los barcos que salen en él. Mientras el reloj se
	 * detiene a leerlo, una raya al pie marca cuánto falta para seguir. Clic en
	 * cualquiera lleva el reloj a ese momento y se detiene a leerlo.
	 */
	let lista = $state.raw<HTMLDivElement>();

	const actual = $derived(indiceEn(reloj.t));

	/** Separador de día donde cambia la fecha. */
	const diaDe = (t: number) => fechaDe(t).getUTCDate();

	// Suave cuando el reloj avanza un hecho; de golpe en un salto grande (la
	// línea de tiempo, un `?t=`), que un barrido por 20 filas marea.
	let anterior = -1;
	$effect(() => {
		if (!lista || actual < 0) return;
		const el = lista.querySelector<HTMLElement>(`[data-i="${actual}"]`);
		const salto = Math.abs(actual - anterior) > 2;
		anterior = actual;
		el?.scrollIntoView({ block: salto ? 'center' : 'nearest', behavior: salto ? 'auto' : 'smooth' });
	});

	function verEnMapa(e: Evento) {
		camara.encuadrar(puntosDelHecho(e, reloj.t));
	}
</script>

<div class="bitacora panel">
	<div class="titulo">
		<span class="label">Bitácora</span>
		<span class="label mono cuenta">{Math.max(0, actual + 1)} / {EVENTOS.length}</span>
	</div>
	<div class="lista" bind:this={lista}>
		{#each EVENTOS as e, i (e.t)}
			{#if i === 0 || diaDe(e.t) !== diaDe(EVENTOS[i - 1].t)}
				<span class="dia label">{diaDe(e.t)} de abril</span>
			{/if}
			<div class="evento" class:pasado={i < actual} class:actual={i === actual} data-i={i} style:--c={COLOR_CLASE[e.clase]}>
				<button class="cabeza" onclick={() => reloj.irA(e.t, true)}>
					<span class="hora mono">{horaCorta(e.t)}</span>
					<span class="marca"></span>
					<strong>{e.titulo}</strong>
				</button>
				{#if i === actual}
					<div class="cuerpo">
						<p class="detalle">{e.detalle}</p>
						<div class="pie">
							{#each e.barcos ?? [] as id (id)}
								{@const b = BARCO[id]}
								{#if b}
									<span
										class="chip"
										style:--b={b.color}
										title={b.derrota ? b.papel : `${b.papel} Solo por radio: su posición ese día no quedó registrada.`}
									>
										<span class="punto" class:radio={!b.derrota}></span>
										{b.nombre}
									</span>
								{/if}
							{/each}
							<button class="ver" onclick={() => verEnMapa(e)}>Ver en el mapa ›</button>
						</div>
					</div>
					{#if reloj.retencion > 0}
						<span class="lectura" style:transform="scaleX({reloj.lectura})"></span>
					{/if}
				{/if}
			</div>
		{/each}
	</div>
</div>

<style>
	.bitacora {
		position: fixed;
		top: calc(1rem + 6.2rem + 0.6rem);
		bottom: 1rem;
		left: 1rem;
		z-index: 30;
		width: 268px;
		display: flex;
		flex-direction: column;
		overflow: hidden;
	}

	.titulo {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0.6rem 0.8rem 0.45rem;
		border-bottom: 1px solid var(--line);
	}

	.cuenta {
		letter-spacing: 0.05em;
	}

	.lista {
		flex: 1;
		overflow-y: auto;
		padding: 0.4rem 0.5rem 0.6rem;
		scrollbar-width: thin;
		scrollbar-color: rgba(126, 190, 255, 0.2) transparent;
	}

	.dia {
		display: block;
		margin: 0.5rem 0.3rem 0.2rem;
		font-size: 0.56rem;
	}

	.evento {
		position: relative;
		border: 1px solid transparent;
		border-radius: 10px;
		color: var(--dim);
		transition:
			background 140ms ease,
			color 140ms ease;
	}

	.evento:hover {
		background: rgba(255, 255, 255, 0.03);
		color: var(--muted);
	}

	.evento.pasado {
		color: var(--muted);
	}

	.evento.actual {
		color: var(--ink);
		background: var(--accent-soft);
		border-color: rgba(76, 201, 255, 0.35);
	}

	.cabeza {
		display: grid;
		grid-template-columns: 2.2rem 0.6rem 1fr;
		align-items: start;
		gap: 0.3rem;
		width: 100%;
		padding: 0.32rem 0.3rem;
		border: none;
		background: none;
		color: inherit;
		text-align: left;
		cursor: pointer;
	}

	.hora {
		font-size: 0.64rem;
		padding-top: 0.1rem;
	}

	.marca {
		width: 7px;
		height: 7px;
		margin-top: 0.25rem;
		border-radius: 50%;
		background: var(--c);
		opacity: 0.35;
	}

	.evento.pasado .marca,
	.evento.actual .marca {
		opacity: 1;
		box-shadow: 0 0 8px var(--c);
	}

	.cabeza strong {
		font-size: 0.74rem;
		font-weight: 600;
		line-height: 1.25;
	}

	/* Bajo el título, alineado con él. */
	.cuerpo {
		padding: 0 0.45rem 0.5rem 3.7rem;
	}

	.detalle {
		margin: 0;
		font-size: 0.68rem;
		line-height: 1.35;
		color: var(--muted);
	}

	.pie {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.3rem;
		margin-top: 0.4rem;
	}

	/* Los barcos del hecho: un punto de su color; hueco si solo entra por radio. */
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		padding: 0.1rem 0.45rem 0.1rem 0.35rem;
		border: 1px solid var(--line);
		border-radius: 999px;
		background: rgba(255, 255, 255, 0.03);
		font-size: 0.62rem;
		color: var(--ink);
		cursor: default;
	}

	.punto {
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: var(--b);
		box-shadow: 0 0 6px var(--b);
	}

	.punto.radio {
		background: none;
		border: 1.5px solid var(--b);
		box-shadow: none;
	}

	.ver {
		margin-left: auto;
		padding: 0.1rem 0.1rem;
		border: none;
		background: none;
		font-size: 0.62rem;
		color: var(--accent);
		cursor: pointer;
	}

	.ver:hover {
		color: #d6f2ff;
	}

	/* Cuánto va de la pausa de lectura: se llena y el reloj sigue. */
	.lectura {
		position: absolute;
		left: 0.6rem;
		right: 0.6rem;
		bottom: 3px;
		height: 2px;
		border-radius: 1px;
		background: var(--c);
		box-shadow: 0 0 6px var(--c);
		opacity: 0.8;
		transform-origin: left center;
	}
</style>
