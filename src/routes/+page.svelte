<script lang="ts">
	import AtlanticMap from '#lib/map/AtlanticMap.svelte';
	import Bitacora from '#lib/ui/Bitacora.svelte';
	import Reloj from '#lib/ui/Reloj.svelte';
	import { page } from '$app/state';
	import { minuto } from '#lib/domain/viaje.ts';
	import { reloj } from '#lib/state/reloj.svelte.ts';

	// `?t=1912-04-14T23:40` abre el viaje en ese momento (hora del barco).
	$effect(() => {
		const t = page.url.searchParams.get('t');
		if (t && /^1912-04-\d\dT\d\d:\d\d$/.test(t)) reloj.irA(minuto(t));
	});
</script>

<svelte:head>
	<title>Titanic · 1912</title>
</svelte:head>

<AtlanticMap />
<Reloj />
<Bitacora />

<a class="marca panel" href="/">
	<span class="dot"></span>
	<span class="mono">RMS TITANIC · ABRIL 1912</span>
</a>

<style>
	.marca {
		position: fixed;
		top: 1rem;
		right: 1rem;
		z-index: 30;
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.55rem 0.9rem;
		font-size: 0.62rem;
		letter-spacing: 0.2em;
		color: var(--muted);
	}

	.dot {
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: var(--warn);
		box-shadow: 0 0 8px var(--warn);
	}
</style>
