import { distanceKm, interpolate, type LonLat } from './geo';

/**
 * El viaje inaugural del RMS Titanic, 10–15 de abril de 1912, como datos
 * puros: puertos, derrota con horarios y bitácora. Nada aquí sabe de mapas.
 *
 * Todos los tiempos van en "hora del barco" (la que llevaba a bordo, que se
 * ajustaba cada noche al meridiano), guardados como minutos desde la salida de
 * Southampton. Las posiciones intermedias se interpolan por círculo máximo
 * entre puntos fechados, así que la velocidad sale sola de la distancia y el
 * tiempo entre un punto y el siguiente.
 */

export const NMI_KM = 1.852;

/** Minutos desde la salida de Southampton (10 abr 1912, 12:15). */
export type Minuto = number;

const EPOCH = Date.UTC(1912, 3, 10, 12, 15);

/** "1912-04-14T23:40" en hora del barco → minutos de viaje. */
export function minuto(iso: string): Minuto {
	const [d, h] = iso.split('T');
	const [y, m, day] = d.split('-').map(Number);
	const [hh, mm] = h.split(':').map(Number);
	return (Date.UTC(y, m - 1, day, hh, mm) - EPOCH) / 60000;
}

export function fechaDe(min: Minuto): Date {
	return new Date(EPOCH + min * 60000);
}

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export function fechaLarga(min: Minuto): string {
	const f = fechaDe(min);
	return `${DIAS[f.getUTCDay()]} ${f.getUTCDate()} ${MESES[f.getUTCMonth()]} 1912`;
}

export function horaCorta(min: Minuto): string {
	const f = fechaDe(min);
	return `${String(f.getUTCHours()).padStart(2, '0')}:${String(f.getUTCMinutes()).padStart(2, '0')}`;
}

// ---- puertos --------------------------------------------------------------

export type Puerto = {
	id: string;
	nombre: string;
	pais: string;
	lonLat: LonLat;
	/** Qué pasó ahí en una línea. */
	nota: string;
	/** Nunca llegó: se dibuja como destino, no como escala. */
	destino?: boolean;
};

export const PUERTOS: Puerto[] = [
	{
		id: 'southampton',
		nombre: 'Southampton',
		pais: 'Inglaterra',
		lonLat: [-1.4044, 50.8965],
		nota: 'Salida del muelle 44, miércoles 10 de abril al mediodía.'
	},
	{
		id: 'cherbourg',
		nombre: 'Cherburgo',
		pais: 'Francia',
		lonLat: [-1.6222, 49.6456],
		nota: 'Fondeado en la rada; 274 pasajeros suben en los tenders Nomadic y Traffic.'
	},
	{
		id: 'queenstown',
		nombre: 'Queenstown (Cobh)',
		pais: 'Irlanda',
		lonLat: [-8.2945, 51.8503],
		nota: 'Última escala. Suben 123 pasajeros; bajan 7 y un fogonero que desertó.'
	},
	{
		id: 'nueva-york',
		nombre: 'Nueva York',
		pais: 'Estados Unidos',
		lonLat: [-74.0445, 40.6892],
		nota: 'Muelle 59 de la White Star Line. La llegada estaba prevista el miércoles 17.',
		destino: true
	}
];

// ---- la derrota ----------------------------------------------------------

export type Punto = { t: Minuto; lonLat: LonLat; nombre?: string };

/**
 * La derrota real, fechada. Entre dos puntos el barco sigue el círculo máximo
 * a velocidad constante. Las horas de escala y la del choque son las de los
 * registros; las de paso por la costa son aproximadas.
 */
export const DERROTA: Punto[] = [
	{ t: minuto('1912-04-10T12:15'), lonLat: [-1.4044, 50.8965], nombre: 'Southampton' },
	{ t: minuto('1912-04-10T12:50'), lonLat: [-1.31, 50.805], nombre: 'Calshot' },
	{ t: minuto('1912-04-10T13:40'), lonLat: [-0.95, 50.66], nombre: 'Nab' },
	{ t: minuto('1912-04-10T18:30'), lonLat: [-1.6222, 49.6456], nombre: 'Cherburgo' },
	{ t: minuto('1912-04-10T20:10'), lonLat: [-1.6222, 49.6456], nombre: 'Cherburgo' },
	{ t: minuto('1912-04-11T06:30'), lonLat: [-5.75, 49.75], nombre: 'Land’s End' },
	{ t: minuto('1912-04-11T11:30'), lonLat: [-8.2945, 51.8503], nombre: 'Queenstown' },
	{ t: minuto('1912-04-11T13:30'), lonLat: [-8.2945, 51.8503], nombre: 'Queenstown' },
	{ t: minuto('1912-04-11T15:40'), lonLat: [-9.6, 51.36], nombre: 'Fastnet' },
	{ t: minuto('1912-04-14T17:50'), lonLat: [-47.0, 42.0], nombre: 'La Esquina' },
	{ t: minuto('1912-04-14T23:40'), lonLat: [-49.9469, 41.7325], nombre: 'Choque' }
];

/** Donde el Titanic se detuvo para siempre: el pecio. */
export const PECIO: LonLat = [-49.9469, 41.7325];

/** Lo que quedaba por navegar: la ruta prevista hasta Nueva York, nunca recorrida. */
export const RUTA_PREVISTA: LonLat[] = [
	PECIO,
	[-69.62, 40.62], // buque faro de Nantucket
	[-73.83, 40.46], // buque faro de Ambrose
	[-74.0445, 40.6892]
];

export const SALIDA: Minuto = DERROTA[0].t;
export const CHOQUE: Minuto = minuto('1912-04-14T23:40');
export const HUNDIMIENTO: Minuto = minuto('1912-04-15T02:20');
export const FIN: Minuto = minuto('1912-04-15T08:30');

/** Posición del barco en un minuto dado. Tras el choque ya no se mueve. */
export function posicion(t: Minuto): LonLat {
	if (t <= DERROTA[0].t) return DERROTA[0].lonLat;
	if (t >= CHOQUE) return PECIO;
	for (let i = 1; i < DERROTA.length; i++) {
		const a = DERROTA[i - 1];
		const b = DERROTA[i];
		if (t <= b.t) {
			const u = b.t === a.t ? 1 : (t - a.t) / (b.t - a.t);
			return interpolate(a.lonLat, b.lonLat, u);
		}
	}
	return PECIO;
}

/** Velocidad en nudos en un minuto dado (la media del tramo). */
export function nudos(t: Minuto): number {
	if (t < DERROTA[0].t || t >= CHOQUE) return 0;
	for (let i = 1; i < DERROTA.length; i++) {
		const a = DERROTA[i - 1];
		const b = DERROTA[i];
		if (t <= b.t) {
			if (b.t === a.t) return 0;
			const km = distanceKm(a.lonLat, b.lonLat);
			return km / NMI_KM / ((b.t - a.t) / 60);
		}
	}
	return 0;
}

/** Millas náuticas recorridas desde Southampton hasta el minuto `t`. */
export function millas(t: Minuto): number {
	let km = 0;
	for (let i = 1; i < DERROTA.length; i++) {
		const a = DERROTA[i - 1];
		const b = DERROTA[i];
		if (t >= b.t) km += distanceKm(a.lonLat, b.lonLat);
		else {
			km += distanceKm(a.lonLat, posicion(t));
			break;
		}
	}
	return km / NMI_KM;
}

/**
 * La derrota hasta `t` como polilínea densa en lon/lat (un punto cada ~20 km),
 * para que el renderer la trace sin saber de círculos máximos.
 */
export function estelaHasta(t: Minuto): LonLat[] {
	const out: LonLat[] = [DERROTA[0].lonLat];
	for (let i = 1; i < DERROTA.length; i++) {
		const a = DERROTA[i - 1];
		const b = DERROTA[i];
		const fin = Math.min(t, b.t);
		if (fin <= a.t) break;
		const u1 = b.t === a.t ? 1 : (fin - a.t) / (b.t - a.t);
		const km = distanceKm(a.lonLat, b.lonLat) * u1;
		const n = Math.max(1, Math.ceil(km / 20));
		for (let k = 1; k <= n; k++) out.push(interpolate(a.lonLat, b.lonLat, (u1 * k) / n));
		if (fin < b.t) break;
	}
	return out;
}

/** La derrota completa (salida → choque), densificada. */
export const DERROTA_COMPLETA: LonLat[] = estelaHasta(CHOQUE);

// ---- bitácora --------------------------------------------------------------

export type Clase = 'escala' | 'navegacion' | 'hielo' | 'choque' | 'rescate';

export type Evento = {
	t: Minuto;
	clase: Clase;
	titulo: string;
	detalle: string;
};

export const EVENTOS: Evento[] = [
	{
		t: minuto('1912-04-10T12:15'),
		clase: 'escala',
		titulo: 'Zarpa de Southampton',
		detalle: 'Seis remolcadores lo sacan del muelle 44 con 922 pasajeros a bordo.'
	},
	{
		t: minuto('1912-04-10T12:30'),
		clase: 'navegacion',
		titulo: 'Casi choca con el SS New York',
		detalle:
			'La succión de las hélices rompe las amarras del New York, que se acerca a un metro de la popa. El capitán Smith da atrás y lo evita.'
	},
	{
		t: minuto('1912-04-10T18:30'),
		clase: 'escala',
		titulo: 'Fondea en Cherburgo',
		detalle: 'El puerto no tiene muelle para su calado: los pasajeros llegan en tenders. Entre ellos, los Astor y Margaret Brown.'
	},
	{
		t: minuto('1912-04-10T20:10'),
		clase: 'escala',
		titulo: 'Zarpa de Cherburgo',
		detalle: 'Rumbo oeste por el Canal, de noche, hacia Irlanda.'
	},
	{
		t: minuto('1912-04-11T11:30'),
		clase: 'escala',
		titulo: 'Fondea en Queenstown',
		detalle: 'A dos millas de Roche’s Point. Suben 123 pasajeros, casi todos de tercera clase, y 1,385 sacas de correo.'
	},
	{
		t: minuto('1912-04-11T13:30'),
		clase: 'escala',
		titulo: 'Zarpa de Queenstown',
		detalle: 'Última vez que toca tierra. A bordo, cerca de 2,224 personas.'
	},
	{
		t: minuto('1912-04-12T12:00'),
		clase: 'navegacion',
		titulo: 'Singladura: 386 millas',
		detalle: 'Primer día completo de mar. Mar en calma, tiempo claro.'
	},
	{
		t: minuto('1912-04-13T12:00'),
		clase: 'navegacion',
		titulo: 'Singladura: 519 millas',
		detalle: 'Se encienden más calderas. Ismay presume de llegar antes de lo previsto.'
	},
	{
		t: minuto('1912-04-14T09:00'),
		clase: 'hielo',
		titulo: 'Aviso de hielo: Caronia',
		detalle: 'Bergs, growlers y campo de hielo en 42°N, de 49° a 51°W. Smith lo lee y lo clava en el puente.'
	},
	{
		t: minuto('1912-04-14T12:00'),
		clase: 'navegacion',
		titulo: 'Singladura: 546 millas',
		detalle: 'La mejor del viaje: 22.5 nudos de media.'
	},
	{
		t: minuto('1912-04-14T13:42'),
		clase: 'hielo',
		titulo: 'Aviso de hielo: Baltic',
		detalle: 'Smith se lo enseña a Ismay, que se lo guarda en el bolsillo durante horas.'
	},
	{
		t: minuto('1912-04-14T13:45'),
		clase: 'hielo',
		titulo: 'Aviso de hielo: Amerika',
		detalle: 'Dos grandes icebergs en 41°27’N, 50°8’W. Nunca llega al puente.'
	},
	{
		t: minuto('1912-04-14T17:50'),
		clase: 'navegacion',
		titulo: 'Vira en “la Esquina”',
		detalle: 'El punto donde la ruta cambia a rumbo S 86° W hacia Nantucket. Smith retrasa el viraje unos minutos, quizá por el hielo.'
	},
	{
		t: minuto('1912-04-14T19:30'),
		clase: 'hielo',
		titulo: 'Aviso de hielo: Californian',
		detalle: 'Tres grandes icebergs a 5 millas al sur del Californian. Llega al puente, no al capitán.'
	},
	{
		t: minuto('1912-04-14T21:40'),
		clase: 'hielo',
		titulo: 'Aviso de hielo: Mesaba',
		detalle: 'Mucho hielo pesado y gran número de icebergs justo en la derrota. Phillips lo deja a un lado: está saturado de telegramas de pasajeros.'
	},
	{
		t: minuto('1912-04-14T23:00'),
		clase: 'hielo',
		titulo: 'El Californian avisa que está parado entre hielo',
		detalle: '“Cállate, cállate, estoy trabajando con Cape Race”, contesta Phillips. El Californian apaga la radio a las 23:30.'
	},
	{
		t: minuto('1912-04-14T23:40'),
		clase: 'choque',
		titulo: 'Choca con el iceberg',
		detalle:
			'Fleet lo ve desde la cofa a unos 450 m. Murdoch ordena todo a babor y atrás toda; el casco roza el hielo por estribor y se abren cinco compartimentos.'
	},
	{
		t: minuto('1912-04-15T00:05'),
		clase: 'rescate',
		titulo: 'Orden de descubrir los botes',
		detalle: 'Andrews calcula una hora, hora y media. Hay botes para 1,178 personas.'
	},
	{
		t: minuto('1912-04-15T00:15'),
		clase: 'rescate',
		titulo: 'Primer CQD',
		detalle: 'Phillips transmite la posición 41°46’N, 50°14’W. El Carpathia, a 58 millas, responde a las 00:25 y vira a toda máquina.'
	},
	{
		t: minuto('1912-04-15T00:45'),
		clase: 'rescate',
		titulo: 'Primer bote al agua',
		detalle: 'El bote 7, con 28 personas de 65. Se lanza el primer cohete de socorro.'
	},
	{
		t: minuto('1912-04-15T02:05'),
		clase: 'rescate',
		titulo: 'Último bote: el plegable D',
		detalle: 'La proa ya está bajo el agua. Smith releva a los operadores de radio.'
	},
	{
		t: minuto('1912-04-15T02:20'),
		clase: 'choque',
		titulo: 'Se hunde',
		detalle: 'Se parte entre la tercera y cuarta chimenea. Mueren cerca de 1,500 personas; el agua está a -2 °C.'
	},
	{
		t: minuto('1912-04-15T04:10'),
		clase: 'rescate',
		titulo: 'Llega el Carpathia',
		detalle: 'Recoge el primer bote, el 2. En cuatro horas sube a 705 supervivientes.'
	},
	{
		t: minuto('1912-04-15T08:30'),
		clase: 'rescate',
		titulo: 'El Carpathia pone rumbo a Nueva York',
		detalle: 'Llegará el jueves 18 por la noche, bajo la lluvia, con 40,000 personas esperando en los muelles.'
	}
];

export const COLOR_CLASE: Record<Clase, string> = {
	escala: '#4cc9ff',
	navegacion: '#e9f3ff',
	hielo: '#bfe3ff',
	choque: '#ff6b6b',
	rescate: '#ffd166'
};
