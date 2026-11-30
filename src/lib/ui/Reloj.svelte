<script lang="ts">
	import { FIN, SALIDA, fechaLarga, horaCorta, minuto } from '#lib/domain/viaje.ts';
	import { VELOCIDADES, reloj } from '#lib/state/reloj.svelte.ts';

	/**
	 * El reloj de a bordo: fecha y hora de 1912, la velocidad a la que corre y
	 * una línea de tiempo del viaje entero para ir a cualquier momento.
	 * La barra espaciadora pausa y reanuda.
	 */
	const etiqueta = (v: number) => (v === 0 ? '❚❚' : v === 0.25 ? '¼×' : `${v}×`);
	const ayuda = (v: number) => (v === 0 ? 'Pausa (espacio)' : `${v} h de viaje por segundo`);

	const TOTAL = FIN - SALIDA;
	/** Las medianoches, como marcas en la línea. */
	const dias = [11, 12, 13, 14, 15].map((d) => ({
		dia: d,
		pos: ((minuto(`1912-04-${String(d).padStart(2, '0')}T00:00`) - SALIDA) / TOTAL) * 100
	}));

	function onKey(event: KeyboardEvent) {
		if (event.code !== 'Space' || event.repeat) return;
		const el = event.target as HTMLElement | null;
		if (el?.closest('button, input, textarea, select, [contenteditable]')) return;
		event.preventDefault();
		reloj.alternarPausa();
	}
</script>

<svelte:window onkeydown={onKey} />

<div class="reloj panel">
	<div class="cabecera">
		<div class="fila">
			<span class="label fecha">{fechaLarga(reloj.t)}</span>
			{#if reloj.velocidad > 0 && reloj.retencion > 0}
				<span class="nota leyendo" title="El reloj se detiene un momento en cada hecho para que se alcance a leer">leyendo</span>
			{:else if reloj.velocidad > 0 && reloj.freno < 0.6}
				<span class="nota despacio" title="Hechos muy seguidos: el reloj se frena solo para que se alcancen a leer">despacio</span>
			{/if}
		</div>
		<div class="fila">
			<span class="mono big">{horaCorta(reloj.t)}</span>
			<div class="velocidades">
				{#each VELOCIDADES as v, i (v)}
					<button class="ctl" class:is-active={reloj.velocidad === i} title={ayuda(v)} aria-label={ayuda(v)} onclick={() => (reloj.velocidad = i)}>
						{etiqueta(v)}
					</button>
				{/each}
			</div>
		</div>
	</div>
	<div class="linea">
		<input
			type="range"
			min={SALIDA}
			max={FIN}
			step="1"
			value={reloj.t}
			aria-label="Momento del viaje"
			oninput={(e) => reloj.irA(+e.currentTarget.value)}
		/>
		<div class="dias" aria-hidden="true">
			{#each dias as d (d.dia)}
				<span style:left="{d.pos}%">{d.dia}</span>
			{/each}
		</div>
	</div>
</div>

<style>
	.reloj {
		position: fixed;
		top: 1rem;
		left: 1rem;
		z-index: 30;
		width: 268px;
		display: flex;
		flex-direction: column;
		gap: 0.4rem;
		padding: 0.55rem 0.7rem 0.45rem 0.8rem;
	}

	.cabecera {
		display: flex;
		flex-direction: column;
		gap: 0.15rem;
	}

	/* Arriba la fecha y por qué el reloj va como va; abajo la hora y las velocidades. Así nada empuja a los botones. */
	.fila {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		white-space: nowrap;
	}

	.big {
		font-size: 1.05rem;
		line-height: 1.1;
	}

	.fecha {
		font-size: 0.58rem;
	}

	/* Junto a la hora, por qué el reloj va como va: detenido leyendo un hecho, o frenado a propósito. */
	.nota {
		font-family: 'Inter', 'Segoe UI', system-ui, sans-serif;
		font-size: 0.5rem;
		letter-spacing: 0.14em;
		text-transform: uppercase;
	}

	.leyendo {
		color: var(--accent);
	}

	.despacio {
		color: var(--warn);
		animation: latir 1.6s ease-in-out infinite;
	}

	@keyframes latir {
		50% {
			opacity: 0.45;
		}
	}

	.velocidades {
		display: flex;
		gap: 0.15rem;
	}

	.velocidades .ctl {
		padding: 0.22rem 0.3rem;
		font-size: 0.64rem;
		min-width: 1.7rem;
		justify-content: center;
	}

	.linea {
		position: relative;
		padding-bottom: 0.8rem;
	}

	.linea input {
		width: 100%;
		margin: 0;
		accent-color: var(--accent);
		cursor: pointer;
	}

	.dias span {
		position: absolute;
		bottom: 0;
		transform: translateX(-50%);
		font-size: 0.56rem;
		opacity: 0.55;
		font-variant-numeric: tabular-nums;
	}

	@media (max-width: 900px) {
		.reloj {
			width: calc(100vw - 2rem);
		}
	}
</style>
