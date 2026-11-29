import type { LonLat } from '#lib/domain/geo.ts';

/**
 * Pedidos de cámara desde los paneles: «encuadra estos puntos». El mapa es
 * quien sabe proyectar y volar; los paneles solo dicen qué quieren ver. Cada
 * pedido lleva un número propio para que repetir el mismo vuelva a volar.
 */
class Camara {
	pedido = $state.raw<{ puntos: LonLat[]; n: number } | null>(null);
	#n = 0;

	encuadrar(puntos: LonLat[]) {
		if (puntos.length) this.pedido = { puntos, n: ++this.#n };
	}
}

export const camara = new Camara();
