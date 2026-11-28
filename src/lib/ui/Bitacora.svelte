<script lang="ts">
	import { COLOR_CLASE, EVENTOS, fechaDe, horaCorta } from '#lib/domain/viaje.ts';
	import { reloj } from '#lib/state/reloj.svelte.ts';

	/**
	 * La bitácora: todo lo que pasó, en orden. Lo ya ocurrido se ve encendido,
	 * lo que viene apagado; el último evento ocurrido es el actual y se queda a
	 * la vista. Clic en cualquiera lleva el reloj a ese momento.
	 */
	let lista = $state.raw<HTMLDivElement>();

	const actual = $derived.by(() => {
		let i = -1;
		for (let j = 0; j < EVENTOS.length; j++) if (EVENTOS[j].t <= reloj.t) i = j;
		return i;
	});

	/** Separador de día donde cambia la fecha. */
	const diaDe = (t: number) => fechaDe(t).getUTCDate();

	// Suave cuando el reloj avanza un evento; de golpe en un salto grande (la
	// línea de tiempo, un `?t=`), que un barrido por 20 filas marea.
	let anterior = -1;
	$effect(() => {
		if (!lista || actual < 0) return;
		const el = lista.querySelector<HTMLElement>(`[data-i="${actual}"]`);
		const salto = Math.abs(actual - anterior) > 2;
		anterior = actual;
		el?.scrollIntoView({ block: salto ? 'center' : 'nearest', behavior: salto ? 'auto' : 'smooth' });
	});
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
			<button
				class="evento"
				class:pasado={i < actual}
				class:actual={i === actual}
				data-i={i}
				style:--c={COLOR_CLASE[e.clase]}
				onclick={() => reloj.irA(e.t)}
			>
				<span class="hora mono">{horaCorta(e.t)}</span>
				<span class="marca"></span>
				<span class="texto">
					<strong>{e.titulo}</strong>
					{#if i === actual}
						<span class="detalle">{e.detalle}</span>
					{/if}
				</span>
			</button>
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
		display: grid;
		grid-template-columns: 2.2rem 0.6rem 1fr;
		align-items: start;
		gap: 0.3rem;
		width: 100%;
		padding: 0.32rem 0.3rem;
		border: 1px solid transparent;
		border-radius: 10px;
		background: none;
		text-align: left;
		cursor: pointer;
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

	.texto {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		font-size: 0.74rem;
		line-height: 1.25;
	}

	.texto strong {
		font-weight: 600;
	}

	.detalle {
		font-size: 0.68rem;
		color: var(--muted);
		line-height: 1.35;
	}
</style>
