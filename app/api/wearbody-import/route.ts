import { NextRequest, NextResponse } from "next/server";

// Proxy a la API de Anthropic para las funciones de IA de la app.
// Solo atiende a un usuario logueado: el cliente manda su ID token de Firebase
// en "Authorization: Bearer <token>" y acá se valida contra Firebase Auth.
// Si ALLOWED_UID está configurada, además tiene que ser ese usuario.

const MAX_TOKENS_TOPE = 4000;

async function uidDelToken(idToken: string): Promise<string | null> {
  const key = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!key) return null;
  try {
    const r = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(key)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      }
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
  const idToken = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  const uid = idToken ? await uidDelToken(idToken) : null;
  const permitido = process.env.ALLOWED_UID;
  if (!uid || (permitido && uid !== permitido)) {
    return NextResponse.json({ error: "No autorizado. Volvé a iniciar sesión." }, { status: 401 });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "ANTHROPIC_API_KEY no está configurada en las variables de entorno del servidor" },
      { status: 500 }
    );
  }

  try {
    const body = await req.json();
    if (typeof body?.max_tokens === "number" && body.max_tokens > MAX_TOKENS_TOPE) {
      body.max_tokens = MAX_TOKENS_TOPE;
    }

    const resp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(body),
    });

    const data = await resp.json();
    return NextResponse.json(data, { status: resp.status });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message || "Error desconocido al contactar la API de Anthropic" },
      { status: 500 }
    );
  }
}
