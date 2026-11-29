import { distanceKm, interpolate, type LonLat } from './geo.ts';
import type { Minuto } from './tiempo.ts';

/**
 * Derrotas fechadas: la línea que sigue un barco, con la hora a la que pasa
 * por cada punto. Entre dos puntos va por el círculo máximo a velocidad
 * constante, así que la velocidad no se escribe: sale de la distancia y del
 * tiempo entre uno y otro. Dos puntos seguidos en el mismo sitio son una
 * parada. Nada aquí sabe de mapas.
 */
export const NMI_KM = 1.852;

export type Punto = { t: Minuto; lonLat: LonLat; nombre?: string };

/** Dónde va en `t`. Antes del primer punto está en el primero; después del último, en el último. */
export function posicionEn(puntos: Punto[], t: Minuto): LonLat {
	const ultimo = puntos[puntos.length - 1];
	if (t <= puntos[0].t) return puntos[0].lonLat;
	if (t >= ultimo.t) return ultimo.lonLat;
	for (let i = 1; i < puntos.length; i++) {
		const a = puntos[i - 1];
		const b = puntos[i];
		if (t <= b.t) return interpolate(a.lonLat, b.lonLat, b.t === a.t ? 1 : (t - a.t) / (b.t - a.t));
	}
	return ultimo.lonLat;
}

/** Nudos en `t`: la media del tramo en curso. 0 parado, antes de salir y al final. */
export function nudosEn(puntos: Punto[], t: Minuto): number {
	if (t < puntos[0].t || t >= puntos[puntos.length - 1].t) return 0;
	for (let i = 1; i < puntos.length; i++) {
		const a = puntos[i - 1];
		const b = puntos[i];
		if (t < b.t) return b.t === a.t ? 0 : distanceKm(a.lonLat, b.lonLat) / NMI_KM / ((b.t - a.t) / 60);
	}
	return 0;
}

/** Millas náuticas navegadas desde el primer punto hasta `t`. */
export function millasEn(puntos: Punto[], t: Minuto): number {
	let km = 0;
	for (let i = 1; i < puntos.length; i++) {
		const a = puntos[i - 1];
		const b = puntos[i];
		if (t >= b.t) km += distanceKm(a.lonLat, b.lonLat);
		else {
			if (t > a.t) km += distanceKm(a.lonLat, posicionEn(puntos, t));
			break;
		}
	}
	return km / NMI_KM;
}

/**
 * La derrota entre dos momentos como polilínea densa en lon/lat (un punto cada
 * ~20 km), para que el renderer la trace sin saber de círculos máximos.
 */
export function trazoEn(puntos: Punto[], desde: Minuto, hasta: Minuto): LonLat[] {
	const t0 = Math.max(desde, puntos[0].t);
	const t1 = Math.min(hasta, puntos[puntos.length - 1].t);
	const out: LonLat[] = [posicionEn(puntos, t0)];
	if (t1 <= t0) return out;
	for (let i = 1; i < puntos.length; i++) {
		const a = puntos[i - 1];
		const b = puntos[i];
		if (b.t <= t0 || b.t === a.t) continue;
		if (a.t >= t1) break;
		const ua = Math.max(0, (t0 - a.t) / (b.t - a.t));
		const ub = Math.min(1, (t1 - a.t) / (b.t - a.t));
		const km = distanceKm(a.lonLat, b.lonLat) * (ub - ua);
		const n = Math.max(1, Math.ceil(km / 20));
		for (let k = 1; k <= n; k++) out.push(interpolate(a.lonLat, b.lonLat, ua + ((ub - ua) * k) / n));
	}
	return out;
}

/**
 * Dos puntos que dan el rumbo en `t`. Navegando, unos minutos antes y después;
 * parado, el final del último tramo que navegó (o el principio del primero, si
 * aún no zarpa). Así un barco fondeado sigue apuntando hacia donde llegó en
 * vez de girar hacia el este.
 */
export function rumboEn(puntos: Punto[], t: Minuto): [LonLat, LonLat] {
	if (nudosEn(puntos, t) > 0.5) return [posicionEn(puntos, t - 5), posicionEn(puntos, t + 5)];
	const navega = (i: number) => distanceKm(puntos[i - 1].lonLat, puntos[i].lonLat) > 0.05;
	for (let i = puntos.length - 1; i >= 1; i--) {
		if (puntos[i].t <= t && navega(i)) return [posicionEn(puntos, puntos[i].t - 5), puntos[i].lonLat];
	}
	for (let i = 1; i < puntos.length; i++) {
		if (navega(i)) return [puntos[i - 1].lonLat, posicionEn(puntos, puntos[i - 1].t + 5)];
	}
	return [puntos[0].lonLat, puntos[0].lonLat];
}
