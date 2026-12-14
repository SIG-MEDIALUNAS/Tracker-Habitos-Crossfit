import { NextRequest, NextResponse } from "next/server";
import { enviar, faltaConfig } from "@/lib/push-server";

// Manda una notificación de prueba a los celulares suscriptos.
// Solo para el usuario logueado (mismo control que la ruta de IA).
export const dynamic = "force-dynamic";

async function uidDelToken(idToken: string): Promise<string | null> {
  const key = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!key) return null;
  try {
    const r = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(key)}`,
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken }) }
    );
    if (!r.ok) return null;
    const d = await r.json();
    return d?.users?.[0]?.localId || null;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const auth = req.headers.get("authorization") || "";
  const uid = auth.startsWith("Bearer ") ? await uidDelToken(auth.slice(7)) : null;
  const permitido = process.env.ALLOWED_UID;
  if (!uid || (permitido && uid !== permitido)) {
    return NextResponse.json({ error: "No autorizado. Volvé a iniciar sesión." }, { status: 401 });
  }
  const falta = faltaConfig();
  if (falta) return NextResponse.json({ error: `Falta configurar ${falta} en Vercel` }, { status: 500 });
  try {
    const r = await enviar([{ id: "prueba", titulo: "🔔 Avisos activados", cuerpo: "Así te van a llegar los avisos del plan, aunque la app esté cerrada." }]);
    return NextResponse.json(r);
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Error" }, { status: 500 });
  }
}
