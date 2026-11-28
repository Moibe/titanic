import { EVENTOS, FIN, SALIDA, type Minuto } from '#lib/domain/viaje.ts';

/**
 * El reloj del viaje: un minuto de 1912, de la salida de Southampton a la
 * mañana del rescate. Corre con rAF mientras haya vista montada; en pausa no
 * cuesta nada.
 *
 * Velocidades en horas de viaje por segundo real: a 1× el viaje entero dura
 * ~2 minutos... en mar abierto. Donde los hechos se amontonan (la noche del
 * 14 al 15) el reloj se frena solo, para que cada uno se alcance a leer.
 */
export const VELOCIDADES = [0, 0.25, 1, 4, 12] as const;

/**
 * Cuánto se frena el reloj en un momento dado, de 1 (nada) a `MINIMO`.
 * Depende del hueco entre el hecho anterior y el siguiente: con tres horas o
 * más entre ellos corre a su velocidad; con hechos cada diez minutos va a un
 * octavo. Suaviza con el cuadrado para que la entrada a la zona densa no sea
 * un frenazo.
 */
const HUECO_PLENO = 180;
const MINIMO = 0.12;
export function freno(t: Minuto): number {
	let prev = SALIDA;
	let next = FIN;
	for (const e of EVENTOS) {
		if (e.t <= t) prev = e.t;
		else {
			next = e.t;
			break;
		}
	}
	const hueco = Math.max(1, next - prev);
	const u = Math.min(1, hueco / HUECO_PLENO);
	return MINIMO + (1 - MINIMO) * u * u;
}

class Reloj {
	t = $state<Minuto>(SALIDA);
	velocidad = $state(2);
	/** La velocidad a la que volver tras una pausa. */
	#antes = 2;
	#vistas = 0;
	#frame = 0;
	#ultimo = 0;

	get corriendo() {
		return VELOCIDADES[this.velocidad] > 0 && this.t < FIN;
	}

	get progreso() {
		return (this.t - SALIDA) / (FIN - SALIDA);
	}

	/** El freno en curso, para que la UI diga que va despacio a propósito. */
	get freno() {
		return freno(this.t);
	}

	irA(t: Minuto) {
		this.t = Math.max(SALIDA, Math.min(FIN, t));
	}

	alternarPausa() {
		if (this.velocidad === 0) this.velocidad = this.#antes || 2;
		else {
			this.#antes = this.velocidad;
			this.velocidad = 0;
		}
	}

	/** Una vista se montó: arranca el loop si es la primera. Devuelve el detach. */
	attach() {
		this.#vistas++;
		if (this.#vistas === 1) this.#arrancar();
		return () => {
			this.#vistas--;
			if (this.#vistas === 0) this.#parar();
		};
	}

	#arrancar() {
		this.#ultimo = performance.now();
		const paso = (ahora: number) => {
			const dt = Math.min(0.1, (ahora - this.#ultimo) / 1000);
			this.#ultimo = ahora;
			const v = VELOCIDADES[this.velocidad];
			if (v > 0 && this.t < FIN) {
				this.t = Math.min(FIN, this.t + v * 60 * dt * freno(this.t));
			}
			this.#frame = requestAnimationFrame(paso);
		};
		this.#frame = requestAnimationFrame(paso);
	}

	#parar() {
		cancelAnimationFrame(this.#frame);
		this.#frame = 0;
	}
}

export const reloj = new Reloj();
