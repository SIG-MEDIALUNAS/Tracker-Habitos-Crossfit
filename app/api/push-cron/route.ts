import { NextRequest, NextResponse } from "next/server";
import { calcularAvisos, enviar, faltaConfig } from "@/lib/push-server";

// Lo llama Vercel Cron una vez por día (ver vercel.json) y manda los avisos
// importantes al celu aunque la app esté cerrada.
export const dynamic = "force-dynamic";
const MAX_AVISOS = 3;

export async function GET(req: NextRequest) {
  const secreto = process.env.CRON_SECRET;
  if (!secreto || req.headers.get("authorization") !== `Bearer ${secreto}`) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const falta = faltaConfig();
  if (falta) return NextResponse.json({ error: `Falta configurar ${falta}` }, { status: 500 });

  try {
    const avisos = (await calcularAvisos()).slice(0, MAX_AVISOS);
    if (!avisos.length) return NextResponse.json({ avisos: 0 });
    const r = await enviar(avisos);
    return NextResponse.json({ avisos: avisos.length, ...r });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Error" }, { status: 500 });
  }
}
