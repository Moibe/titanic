import { bearing, destination, type LonLat } from './geo.ts';
import { NMI_KM, posicionEn, type Punto } from './derrota.ts';
import { minuto, type Minuto } from './tiempo.ts';
import { AVISOS, CAPE_RACE, FIN, NANTUCKET, NOCHE, PECIO, SALIDA, posicion, puntosDelHielo, type Evento } from './viaje.ts';

/**
 * Los otros barcos del relato.
 *
 * Los que tienen derrota salen en el mapa, y sus horas y posiciones vienen de
 * las investigaciones de 1912: el mensaje del propio Californian, su diario y
 * el testimonio de Lord; el de Rostron para el Carpathia. Los que no la tienen
 * solo entran por radio: nadie registró dónde estaban al mandar su aviso, así
 * que en el mapa aparece lo que avisaron (el hielo), no ellos.
 */
export type Barco = {
	id: string;
	nombre: string;
	naviera: string;
	color: string;
	/** Su papel en el relato, en una línea. */
	papel: string;
	derrota?: Punto[];
	/** Desde cuándo sale en el mapa: cuando entra al relato. Por omisión, el primer punto de su derrota. */
	desde?: Minuto;
};

const millas = (n: number) => n * NMI_KM;

/** Los que solo entran por radio: el color de los avisos de hielo. */
const RADIO = '#bfe3ff';

/**
 * Donde el Carpathia encontró los botes al amanecer: unas millas al sur del
 * pecio. Aproximado: los botes derivaron con la corriente, y las estimas de
 * Rostron y de Lord no coinciden entre sí.
 */
export const RESCATE: LonLat = [-49.95, 41.65];

/** La posición que transmitió el Titanic, la de Boxhall: unas 13 millas al oeste del pecio. */
export const POSICION_CQD: LonLat = [-50.2333, 41.7667];

/**
 * El Carpathia al oír el CQD: 58 millas al S 52° E de donde encontró los
 * botes. Es el rumbo (N 52° W) y la distancia que dio Rostron, contados desde
 * el sitio real y no desde la posición equivocada del CQD.
 */
const CARPATHIA_AL_CQD: LonLat = destination(RESCATE, 128, millas(58));

/** Rumbo a Nueva York: lo que alcanza a navegar a ~14 nudos hasta que acaba el relato. */
const CARPATHIA_SALIENDO: LonLat = destination(RESCATE, bearing(RESCATE, NANTUCKET), millas(16));

/** Su mensaje de las 18:30 (42°3′N, 49°9′W) y donde paró a las 22:20 (42°5′N, 50°7′W), según Lord. */
const CALIFORNIAN_1830: LonLat = [-49.15, 42.05];
const CALIFORNIAN_PARADO: LonLat = [-50.1167, 42.0833];
/** «8.30, parado junto al Carpathia», dice su diario. */
const JUNTO_AL_CARPATHIA: LonLat = destination(RESCATE, 290, millas(2));

/** Amarrado junto al Oceanic, del otro lado del río (aproximado). */
const NEW_YORK_AMARRADO: LonLat = [-1.4105, 50.8932];

export const BARCOS: Barco[] = [
	{
		id: 'new-york',
		nombre: 'New York',
		naviera: 'American Line',
		color: '#94a3b8',
		papel: 'Amarrado junto al Oceanic, sin carbón por la huelga. El Titanic casi lo arrastra al pasar.',
		derrota: [
			{ t: SALIDA, lonLat: NEW_YORK_AMARRADO },
			{ t: minuto('1912-04-10T13:45'), lonLat: NEW_YORK_AMARRADO }
		]
	},
	{
		id: 'caronia',
		nombre: 'Caronia',
		naviera: 'Cunard',
		color: RADIO,
		papel: 'De Nueva York a Liverpool. Manda el primer aviso de hielo del día.'
	},
	{
		id: 'baltic',
		nombre: 'Baltic',
		naviera: 'White Star Line',
		color: RADIO,
		papel: 'Rumbo a Liverpool. Retransmite el aviso del vapor griego Athenai.'
	},
	{
		id: 'amerika',
		nombre: 'Amerika',
		naviera: 'Hamburg-Amerika',
		color: RADIO,
		papel: 'De Nueva York a Hamburgo. Su aviso iba para Washington; el Titanic solo lo retransmite.'
	},
	{
		id: 'mesaba',
		nombre: 'Mesaba',
		naviera: 'Atlantic Transport Line',
		color: RADIO,
		papel: 'Avisa de hielo pesado justo en la derrota. El aviso nunca llega al puente.'
	},
	{
		id: 'californian',
		nombre: 'Californian',
		naviera: 'Leyland Line',
		color: '#c4b5fd',
		papel: 'Carguero rumbo a Boston. Pasa la noche parado entre el hielo, al norte; ve los cohetes y no acude.',
		derrota: [
			{ t: minuto('1912-04-14T18:30'), lonLat: CALIFORNIAN_1830 },
			{ t: minuto('1912-04-14T22:20'), lonLat: CALIFORNIAN_PARADO },
			{ t: minuto('1912-04-15T06:00'), lonLat: CALIFORNIAN_PARADO },
			{ t: minuto('1912-04-15T07:30'), lonLat: POSICION_CQD },
			{ t: minuto('1912-04-15T08:30'), lonLat: JUNTO_AL_CARPATHIA },
			{ t: FIN, lonLat: JUNTO_AL_CARPATHIA }
		],
		// Entra al relato con su aviso de hielo, no con su posición de las 18:30.
		desde: minuto('1912-04-14T19:30')
	},
	{
		id: 'carpathia',
		nombre: 'Carpathia',
		naviera: 'Cunard',
		color: '#ffd166',
		papel: 'De Nueva York a Fiume. Oye el CQD a 58 millas, llega el primero y recoge a unos 705 supervivientes.',
		derrota: [
			{ t: minuto('1912-04-15T00:25'), lonLat: CARPATHIA_AL_CQD },
			{ t: minuto('1912-04-15T04:05'), lonLat: RESCATE },
			{ t: minuto('1912-04-15T08:50'), lonLat: RESCATE },
			{ t: FIN, lonLat: CARPATHIA_SALIENDO }
		]
	}
];

export const BARCO: Record<string, Barco> = Object.fromEntries(BARCOS.map((b) => [b.id, b]));

/**
 * El escenario de la noche del hundimiento: todo lo que pasa desde `NOCHE`
 * hasta el final del relato cabe aquí. El Titanic desde el aviso del
 * Californian, el pecio y la posición del CQD, el Californian parado al norte
 * y su vuelta de la mañana, el Carpathia desde donde oyó el CQD hasta donde
 * sale hacia Nueva York.
 */
export const ESCENARIO: LonLat[] = [
	posicion(NOCHE),
	CALIFORNIAN_1830,
	PECIO,
	POSICION_CQD,
	CALIFORNIAN_PARADO,
	JUNTO_AL_CARPATHIA,
	RESCATE,
	CARPATHIA_AL_CQD,
	CARPATHIA_SALIENDO
];

/** El día de los avisos: el Titanic desde el primero hasta el del Californian, y el hielo que le van reportando. */
export const ESCENARIO_AVISOS: LonLat[] = [posicion(AVISOS), posicion(NOCHE), [-51, 42], [-50.5, 41.4167]];

/** Mientras Phillips trabaja con Cape Race: el escenario de la noche, abierto hasta el cabo. */
export const ESCENARIO_CAPE_RACE: LonLat[] = [...ESCENARIO, CAPE_RACE];

/** Si el barco está en el mapa en `t`: tiene derrota, ya entró al relato y no ha salido de él. */
export function enMapa(b: Barco, t: Minuto): b is Barco & { derrota: Punto[] } {
	const d = b.derrota;
	return !!d && t >= (b.desde ?? d[0].t) && t <= d[d.length - 1].t;
}

/** Lo que hay que encuadrar para ver un hecho en `t`: el Titanic, los barcos que salen en él y el hielo que reporta. */
export function puntosDelHecho(e: Evento, t: Minuto): LonLat[] {
	const out: LonLat[] = [posicion(t)];
	for (const id of e.barcos ?? []) {
		const b = BARCO[id];
		if (b && enMapa(b, t)) out.push(posicionEn(b.derrota, t));
	}
	if (e.hielo) out.push(...puntosDelHielo(e.hielo));
	if (e.radio?.a === 'cape-race' || e.radio2?.a === 'cape-race') out.push(CAPE_RACE);
	return out;
}
