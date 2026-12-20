// Notificaciones push con la app cerrada (solo servidor).
// Lee los datos de Firestore con una cuenta de servicio y manda los avisos
// del día a los celulares suscriptos.
//
// Variables de entorno en Vercel:
//   FIREBASE_SERVICE_ACCOUNT       JSON de la clave de servicio de Firebase
//   NEXT_PUBLIC_VAPID_PUBLIC_KEY   clave pública VAPID (también la usa el celu)
//   VAPID_PRIVATE_KEY              clave privada VAPID
//   CRON_SECRET                    la usa Vercel para llamar al cron
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import * as webpush from "web-push";

export const PUSH_SUBS_PATH = "vida_personal/_push/subs/actual";

type Sub = { endpoint: string; keys: { p256dh: string; auth: string }; ts?: number };
export type Aviso = { id: string; nivel: "alta" | "media" | "info"; titulo: string; cuerpo: string };

export function faltaConfig(): string | null {
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) return "FIREBASE_SERVICE_ACCOUNT";
  if (!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY) return "NEXT_PUBLIC_VAPID_PUBLIC_KEY";
  if (!process.env.VAPID_PRIVATE_KEY) return "VAPID_PRIVATE_KEY";
  return null;
}

function db(): Firestore {
  if (!getApps().length) {
    const sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT as string);
    initializeApp({ credential: cert(sa) });
  }
  return getFirestore();
}

async function leer(path: string): Promise<any | null> {
  try {
    const sn = await db().doc(path).get();
    return sn.exists ? sn.data() : null;
  } catch {
    return null;
  }
}

// ── Fechas en hora de Argentina (UTC-3, sin horario de verano) ─────────────
function ahoraAR(): Date { return new Date(Date.now() - 3 * 3600e3); } // usar getUTC*
const p2 = (n: number) => String(n).padStart(2, "0");
function mesId(d: Date) { return `${d.getUTCFullYear()}-${p2(d.getUTCMonth() + 1)}`; }
function diaISO(d: Date) { return `${mesId(d)}-${p2(d.getUTCDate())}`; }
function semanaId(d: Date) { // domingo de la semana, igual que vpSemanaId() en la app
  const ini = new Date(d.getTime() - d.getUTCDay() * 864e5);
  return diaISO(ini);
}
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const fmt = (n: number) => Math.round(n || 0).toLocaleString("es-AR");

// ── Avisos del día (los que dependen de la fecha; el resto los muestra la app) ──
export async function calcularAvisos(): Promise<Aviso[]> {
  const hoy = ahoraAR();
  const dia = hoy.getUTCDate(), mid = mesId(hoy), mes = MESES[hoy.getUTCMonth()], hoyISO = diaISO(hoy);
  const ultimoDia = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() + 1, 0)).getUTCDate();
  const sids = [0, 7, 14].map(n => semanaId(new Date(hoy.getTime() - n * 864e5)));

  const [metaR, ing, dol, plantilla, mesF, ...semanas] = await Promise.all([
    leer("vida_personal/_finanzas/meta/actual"),
    leer(`vida_personal/_finanzas/ingresos/${mid}`),
    leer("vida_personal/_finanzas/dolares/lista"),
    leer("vida_personal/_gastos_fijos/plantilla/actual"),
    leer(`vida_personal/_gastos_fijos/meses/${mid}`),
    ...sids.map(s => leer(`vida_personal/_compras/semanas/${s}`)),
  ]);
  const meta = { diaCobroSueldo: 1, diaCobroAlquiler: 10, metaMensual: 1500000, mesInicio: "2027-01", ...(metaR?.version === 2 ? metaR : {}) };
  const av: Aviso[] = [];
  const add = (id: string, nivel: Aviso["nivel"], titulo: string, cuerpo: string) => av.push({ id, nivel, titulo, cuerpo });

  // Cobros
  const dS = meta.diaCobroSueldo || 1, dA = meta.diaCobroAlquiler || 10;
  if (dia === dS) add(`cobro_sueldo_${mid}`, "alta", "💵 Hoy cobrás el sueldo", `Cargá el ingreso, separá $${fmt(meta.metaMensual)} y comprá los dólares.`);
  if (dia === dA) add(`cobro_alq_${mid}`, "alta", "🏡 Hoy cobrás el alquiler de Ituzaingó", "El ingreso extra va entero al ahorro.");
  if (!ing?.items && dia >= dS + 2) add(`ingresos_${mid}`, "media", `📝 Faltan los ingresos de ${mes}`, "Sin ingresos no se puede calcular el ahorro del mes.");
  const usdMes = (dol?.items || []).filter((d: any) => (d.fecha || "").slice(0, 7) === mid).reduce((a: number, d: any) => a + (d.usd || 0), 0);
  if (mid >= meta.mesInicio && !usdMes && dia >= dS + 3) add(`usd_${mid}`, "media", `💲 Todavía no compraste dólares en ${mes}`, "Pagate primero: el día de cobro, dólares y después vivís con lo que queda.");

  // Aguinaldo (30/6 y 18/12)
  for (const [mm, dd] of [[5, 30], [11, 18]]) {
    const diff = Math.round((Date.UTC(hoy.getUTCFullYear(), mm, dd) - Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), dia)) / 864e5);
    if (diff <= 3 && diff >= -5) add(`aguinaldo_${hoy.getUTCFullYear()}_${mm}`, diff >= 0 ? "alta" : "media",
      diff > 0 ? `🎁 El aguinaldo llega en ${diff} ${diff === 1 ? "día" : "días"}` : diff === 0 ? "🎁 Hoy se cobra el aguinaldo" : "🎁 ¿Ya cobraste el aguinaldo?",
      "Va entero a dólares para el depto. Cargalo en ingresos.");
  }

  // Gastos fijos: vencidos o por vencer
  const filas = (plantilla?.items || []).filter((f: any) => f.activo !== false)
    .map((f: any) => ({ ...f, pagado: !!mesF?.items?.[f.id]?.pagado }));
  const venc = filas.filter((f: any) => !f.pagado && f.vence && Number(f.vence) - dia <= 3);
  if (venc.length) {
    const vencidos = venc.filter((f: any) => Number(f.vence) < dia);
    add(`fijos_${hoyISO}`, vencidos.length ? "alta" : "media", vencidos.length ? "🏠 Gastos fijos vencidos" : "🏠 Gastos fijos por vencer",
      venc.map((f: any) => { const d = Number(f.vence) - dia; return `${f.nombre}: ${d < 0 ? `venció el ${f.vence}` : d === 0 ? "vence hoy" : `vence en ${d} ${d === 1 ? "día" : "días"}`}`; }).join(" · "));
  } else if (dia >= 5 && filas.some((f: any) => !f.pagado)) {
    add(`fijos_${hoyISO}`, dia === 5 ? "media" : "alta", "🏠 Gastos fijos pendientes", `${filas.filter((f: any) => !f.pagado).length} sin pagar este mes.`);
  }

  // Días sin cargar gastos
  let ult = 0;
  semanas.forEach((s: any) => Object.values(s?.dias || {}).forEach((d: any) => (d.items || []).forEach((it: any) => { if (it.ts > ult) ult = it.ts; })));
  if (ult) {
    const dias = Math.floor((Date.now() - ult) / 864e5);
    if (dias >= 2) add(`sin_gastos_${hoyISO}`, dias >= 4 ? "alta" : "media", `⏳ Hace ${dias} días que no cargás gastos`, "Un gasto aproximado sirve más que uno olvidado.");
  } else {
    add(`sin_gastos_${hoyISO}`, "media", "⏳ No cargaste gastos en las últimas semanas", "Usá el botón + Gasto en el momento.");
  }

  // Rutinas
  if (hoy.getUTCDay() === 0) add(`domingo_${hoyISO}`, "info", "🗓️ Revisión del domingo", "10 minutos: mirá cada rubro contra su tope.");
  if (dia >= ultimoDia - 1) add(`cierre_${mid}`, "media", `📊 Cierre de ${mes}`, "Compará tu ahorro con el cronograma.");

  const orden = { alta: 0, media: 1, info: 2 };
  return av.sort((a, b) => orden[a.nivel] - orden[b.nivel]);
}

// El emoji del título pasa a ser el ícono de la notificación (public/av/<código>.png)
const ICONOS = ["1f381","1f389","1f3c1","1f3e0","1f3e1","1f422","1f4b2","1f4b5","1f4c9","1f4ca","1f4cb","1f4dd","1f50e","1f514","1f534","1f5d3","1f7e1","23f3"];
function separarEmoji(titulo: string) {
  const m = titulo.match(/^(\p{Extended_Pictographic})\uFE0F?\s*/u);
  const cp = m ? (m[1].codePointAt(0) as number).toString(16) : "";
  return { titulo: m ? titulo.slice(m[0].length) : titulo, icono: `/av/${ICONOS.includes(cp) ? cp : "1f514"}.png` };
}

// ── Envío ─────────────────────────────────────────────────────────────────
export async function enviar(avisos: { id: string; titulo: string; cuerpo: string }[]) {
  webpush.setVapidDetails("https://tracker-habitos-crossfit.vercel.app",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY as string, process.env.VAPID_PRIVATE_KEY as string);
  const doc = await leer(PUSH_SUBS_PATH);
  const subs: Sub[] = doc?.items || [];
  const vencidas = new Set<string>();
  let enviados = 0;
  for (const s of subs) {
    for (const a of avisos) {
      try {
        await webpush.sendNotification(s, JSON.stringify({ ...separarEmoji(a.titulo), cuerpo: a.cuerpo, tag: a.id }), { TTL: 12 * 3600 });
        enviados++;
      } catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) { vencidas.add(s.endpoint); break; }
      }
    }
  }
  // Saca las suscripciones que el celu dio de baja
  if (vencidas.size) {
    await db().doc(PUSH_SUBS_PATH).set({ items: subs.filter(s => !vencidas.has(s.endpoint)) });
  }
  return { suscripciones: subs.length - vencidas.size, enviados };
}
