"use client";
import { useState, useEffect, useRef } from "react";
import { initializeApp, getApps } from "firebase/app";
import { getFirestore, doc, setDoc, getDoc, onSnapshot } from "firebase/firestore";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from "firebase/auth";
import * as XLSX from "xlsx";

// ─── FIREBASE CONFIG ──────────────────────────────────────────────────────────
const FIREBASE_CONFIG = {
  apiKey:            process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain:        process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId:         process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket:     process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId:             process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};
let db = null, auth = null, firebaseOk = false;
try {
  const app = getApps().length ? getApps()[0] : initializeApp(FIREBASE_CONFIG);
  db = getFirestore(app);
  auth = getAuth(app);
  firebaseOk = true;
} catch(e) { console.warn("Firebase no inicializado", e); }

// Headers para /api/wearbody-import: la ruta exige el token del usuario logueado.
async function vpIaHeaders() {
  const h = { "Content-Type":"application/json" };
  try {
    const t = await auth?.currentUser?.getIdToken();
    if (t) h["Authorization"] = `Bearer ${t}`;
  } catch(e) {}
  return h;
}

const DIAS   = ["Lunes","Martes","Miércoles","Jueves","Viernes","Sábado","Domingo"];
const MESES  = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
const YEARS  = [2026,2027];
const ALL_MONTHS = YEARS.flatMap(y=>MESES.map((m,i)=>({label:`${m} ${y}`,id:`${m.toLowerCase()}_${y}`,year:y,monthIdx:i})));

// ─── TOKEN DE DISEÑO GLOBAL — negro · dorado · blanco ────────────────────────
// Negro base: #0a0a0a  Superficie: #111111  Borde: #1e1e1e  Borde activo: #C9A84C
// Dorado puro: #C9A84C  Dorado suave: #A8843C  Dorado tenue: #C9A84C22
// Texto primario: #F0E6CC  Texto secundario: #888  Texto terciario: #444
// Acento ok: #5C8A4A (verde oscuro, no brillante)  Acento error: #8A3A2A
const G = {
  bg:      "#0a0a0a",
  surf:    "#111111",
  surf2:   "#161616",
  border:  "#1e1e1e",
  borderA: "#C9A84C",
  gold:    "#C9A84C",
  goldSoft:"#A8843C",
  goldDim: "#C9A84C18",
  goldMid: "#C9A84C44",
  text:    "#F0E6CC",
  textSec: "#888888",
  textDim: "#444444",
  ok:      "#5C8A4A",
  okBg:    "#1a2a14",
  err:     "#8A3A2A",
  errBg:   "#2a1010",
};

// ─── STYLES ──────────────────────────────────────────────────────────────────
const S={
  inp:(e)=>({
    width:"100%",fontSize:13,padding:"8px 12px",boxSizing:"border-box",
    border:`1px solid ${e?G.err:G.border}`,borderRadius:4,
    background:e?G.errBg:G.surf2,color:G.text,outline:"none",
    fontFamily:"inherit",
  }),
  bpcc:{fontSize:10,background:G.errBg,color:"#C9724C",border:`1px solid #8A3A2A55`,borderRadius:2,padding:"1px 6px",fontWeight:600,letterSpacing:.5},
  bpc: {fontSize:10,background:G.goldDim,color:G.gold,border:`1px solid ${G.goldMid}`,borderRadius:2,padding:"1px 6px"},
  bok: {fontSize:10,background:G.okBg,color:"#7AB85A",border:`1px solid #5C8A4A55`,borderRadius:2,padding:"2px 7px",fontWeight:500},
  ber: {fontSize:10,background:G.errBg,color:"#C9724C",border:`1px solid #8A3A2A55`,borderRadius:2,padding:"2px 7px",fontWeight:500},
  card:{border:`1px solid ${G.border}`,borderRadius:6,padding:"1rem",background:G.surf,marginBottom:8},
  btn:(p,d)=>({
    padding:"8px 14px",fontSize:12,borderRadius:4,cursor:d?"default":"pointer",
    border:`1px solid ${p?G.gold:G.border}`,
    background:p?G.gold:G.surf2,
    color:p?G.bg:G.textSec,
    opacity:d?.4:1,fontWeight:p?600:400,letterSpacing:p?.5:0,
    fontFamily:"inherit",
  }),
  btnSm:(p)=>({
    padding:"5px 10px",fontSize:11,borderRadius:3,cursor:"pointer",
    border:`1px solid ${p?G.gold:G.border}`,
    background:p?G.gold:G.surf2,
    color:p?G.bg:G.textSec,
    fontWeight:p?600:400,fontFamily:"inherit",
  }),
};

// ─── MENSAJES MOTIVACIONALES (Cristo) ─────────────────────────────────────────
const MENSAJES_CRISTO = [
  "Álvaro, todo lo puedes en Cristo que te fortalece. Hoy es un nuevo día para avanzar.",
  "Álvaro, el Señor es tu pastor. Nada te faltará. Levantate y conquistá el día.",
  "Álvaro, no temas porque yo estoy contigo. No desmayes, porque yo soy tu Dios.",
  "Álvaro, el que comenzó en ti la buena obra, la perfeccionará. Seguí adelante.",
  "Álvaro, encomienda tus obras al Señor y tus pensamientos serán afirmados.",
  "Álvaro, buscá primero el reino de Dios y lo demás será añadido. Empezá por la fe.",
  "Álvaro, la fe sin obras está muerta. Hoy actuás. Hoy avanzás. Hoy ganás.",
  "Álvaro, eres más que vencedor por medio de Aquel que te amó. Que ese poder guíe tu día.",
  "Álvaro, el Señor renovará tus fuerzas. Correrás sin cansarte, caminarás sin fatigarte.",
  "Álvaro, confía en el Señor con todo tu corazón y no te apoyes en tu propia prudencia.",
  "Álvaro, este es el día que hizo el Señor. Alégrense y gócense en él. Aprovechalo al máximo.",
  "Álvaro, pon todo en sus manos. Él cuida de ti. Avanzá con paz y propósito hoy.",
];

// ─── VERSÍCULOS DIARIOS (base Salmos 119) ────────────────────────────────────
const VERSICULOS_BASE = [
  { ref:"Sal 119:97",  texto:"¡Cuánto amo yo tu ley! Todo el día es ella mi meditación." },
  { ref:"Sal 119:105", texto:"Lámpara es a mis pies tu palabra, y lumbrera a mi camino." },
  { ref:"Fil 4:13",    texto:"Todo lo puedo en Cristo que me fortalece." },
  { ref:"Sal 119:11",  texto:"En mi corazón he guardado tus dichos, para no pecar contra ti." },
  { ref:"Rom 8:28",    texto:"Sabemos que a los que aman a Dios, todas las cosas les ayudan a bien." },
  { ref:"Sal 119:165", texto:"Mucha paz tienen los que aman tu ley, y no hay para ellos tropiezo." },
  { ref:"Prov 3:5-6",  texto:"Confía en el Señor con todo tu corazón. Él enderezará tus veredas." },
  { ref:"Sal 23:1",    texto:"El Señor es mi pastor; nada me faltará." },
  { ref:"Is 40:31",    texto:"Los que esperan en el Señor renovarán sus fuerzas." },
  { ref:"Sal 119:133", texto:"Ordena mis pasos con tu palabra, y ninguna iniquidad se enseñoree de mí." },
  { ref:"Mat 6:33",    texto:"Buscad primero el reino de Dios y su justicia, y lo demás será añadido." },
  { ref:"Sal 119:2",   texto:"Bienaventurados los que guardan sus testimonios y le buscan de todo corazón." },
];

// ─── JARVIS WAKE UP — PANTALLA SAGRADA/TECNOLÓGICA ───────────────────────────
function LoginScreen({ onLogin }) {
  const [fase, setFase]           = useState("wake");   // "wake" | "versiculo" | "ready"
  const [versiculo, setVersiculo] = useState("");
  const [mostrarInput, setMostrarInput] = useState(false);
  const [typing, setTyping]       = useState("");
  const [cargandoVers, setCargandoVers] = useState(true);
  const [msgIdx]                  = useState(() => new Date().getDate() % MENSAJES_CRISTO.length);
  const [versBase]                = useState(() => {
    const d = new Date();
    return VERSICULOS_BASE[d.getDate() % VERSICULOS_BASE.length];
  });
  const [versiculoGuardado, setVersiculoGuardado] = useState("");

  // Cargar versículo personal de hoy — Firebase primero, localStorage como fallback
  useEffect(() => {
    const d = new Date();
    const keyLocal = `versiculo_custom_${d.toISOString().slice(0,10)}`;
    const { mesId, wIdx, dIdx } = hoyVp();

    async function cargar() {
      if (firebaseOk) {
        try {
          const snap = await getDoc(doc(db, vpDayPath(mesId, wIdx, dIdx)));
          const vers = snap.exists() ? snap.data().pilares?.fe?.versiculoDelDia : "";
          if (vers) { setVersiculoGuardado(vers); setCargandoVers(false); return; }
        } catch(e) {}
      }
      try { setVersiculoGuardado(localStorage.getItem(keyLocal) || ""); } catch(e) {}
      setCargandoVers(false);
    }
    cargar();
  }, []);

  // Efecto typing para "JARVIS WAKE UP"
  useEffect(() => {
    if (fase !== "wake") return;
    const txt = "JARVIS  WAKE  UP";
    let i = 0;
    const iv = setInterval(() => {
      setTyping(txt.slice(0, i + 1));
      i++;
      if (i >= txt.length) clearInterval(iv);
    }, 80);
    return () => clearInterval(iv);
  }, [fase]);

  async function guardarVersiculo() {
    const d = new Date();
    const keyLocal = `versiculo_custom_${d.toISOString().slice(0,10)}`;
    try { localStorage.setItem(keyLocal, versiculo); } catch(e){}

    if (firebaseOk) {
      const { mesId, wIdx, dIdx } = hoyVp();
      try {
        const path = vpDayPath(mesId, wIdx, dIdx);
        const snap = await getDoc(doc(db, path));
        const pilaresActuales = snap.exists() ? snap.data().pilares || {} : {};
        const feActual = pilaresActuales.fe || {};
        await setDoc(doc(db, path), {
          pilares: { ...pilaresActuales, fe: { ...feActual, versiculoDelDia: versiculo } }
        }, { merge: true });
      } catch(e) {}
    }
    setVersiculoGuardado(versiculo);
    setMostrarInput(false);
  }

  function handleComenzar() {
    onLogin({ nombre:"Álvaro", rol:"vida", turno:"—" });
  }

  const fechaHoy = new Date().toLocaleDateString("es-AR", {
    weekday:"long", day:"numeric", month:"long", year:"numeric"
  });

  // ── FASE 1: JARVIS WAKE UP ──────────────────────────────────────────────────
  if (fase === "wake") {
    return (
      <div style={{
        minHeight:"100vh", background:"#000",
        display:"flex", flexDirection:"column",
        alignItems:"center", justifyContent:"center",
        fontFamily:"'Courier New', monospace", padding:24,
        position:"relative", overflow:"hidden",
      }}>
        {/* Grid de fondo */}
        <div style={{
          position:"absolute", inset:0, opacity:.07,
          backgroundImage:"linear-gradient(#C9A84C 1px, transparent 1px), linear-gradient(90deg, #C9A84C 1px, transparent 1px)",
          backgroundSize:"40px 40px",
          pointerEvents:"none",
        }}/>
        {/* Glow central */}
        <div style={{
          position:"absolute", width:320, height:320,
          background:"radial-gradient(circle, #C9A84C22 0%, transparent 70%)",
          borderRadius:"50%", top:"50%", left:"50%",
          transform:"translate(-50%,-50%)",
          pointerEvents:"none",
        }}/>

        {/* Cruz minimalista */}
        <div style={{position:"relative", marginBottom:32}}>
          <div style={{width:2, height:60, background:"linear-gradient(to bottom, transparent, #C9A84C, transparent)", margin:"0 auto"}}/>
          <div style={{width:36, height:2, background:"linear-gradient(to right, transparent, #C9A84C, transparent)", margin:"-30px auto 0"}}/>
        </div>

        {/* Typing effect */}
        <div style={{
          fontSize:28, fontWeight:700, letterSpacing:8,
          color:"#C9A84C", textAlign:"center", minHeight:40,
          textShadow:"0 0 30px #C9A84C88",
        }}>
          {typing}
          <span style={{opacity: typing.length < 16 ? 1 : 0, transition:"opacity .3s"}}>▋</span>
        </div>

        <div style={{
          fontSize:11, color:"#555", letterSpacing:4,
          marginTop:12, textAlign:"center",
        }}>
          SISTEMA ACTIVO · {fechaHoy.toUpperCase()}
        </div>

        {/* Botón continuar — aparece después del typing */}
        <div style={{
          marginTop:48,
          opacity: typing.length >= 16 ? 1 : 0,
          pointerEvents: typing.length >= 16 ? "auto" : "none",
          transition:"opacity .8s",
          position:"relative",
          zIndex:10,
        }}>
          <button
            type="button"
            onClick={() => setFase("versiculo")}
            style={{
              background:G.goldDim, border:`1px solid ${G.gold}88`,
              color:G.gold, fontSize:13, letterSpacing:3,
              padding:"14px 36px", borderRadius:2, cursor:"pointer",
              fontFamily:"'Courier New', monospace",
              transition:"background .2s, border-color .2s",
              WebkitTapHighlightColor:"transparent",
              touchAction:"manipulation",
              userSelect:"none",
              position:"relative",
              zIndex:10,
              minWidth:160,
              minHeight:48,
            }}
            onMouseOver={e=>{e.currentTarget.style.background=G.goldMid; e.currentTarget.style.borderColor=G.gold;}}
            onMouseOut={e=>{e.currentTarget.style.background=G.goldDim; e.currentTarget.style.borderColor=`${G.gold}88`;}}>
            INICIAR ›
          </button>
        </div>

        {/* Saltear la intro */}
        <button type="button" onClick={handleComenzar}
          style={{position:"absolute", top:16, right:16, zIndex:20, background:"none",
            border:`1px solid ${G.gold}44`, color:`${G.gold}aa`, fontSize:11, letterSpacing:2,
            padding:"8px 12px", borderRadius:2, cursor:"pointer", fontFamily:"inherit"}}>
          SALTEAR ›
        </button>

        {/* Línea inferior */}
        <div style={{position:"absolute", bottom:24, fontSize:9, color:"#333", letterSpacing:2}}>
          UN NUEVO COMIENZO · TAPAS 2 · 14.06.2026
        </div>
      </div>
    );
  }

  // ── FASE 2: VERSÍCULO + MENSAJE ─────────────────────────────────────────────
  if (fase === "versiculo") {
    const versHoy = versiculoGuardado || versBase.texto;
    const refHoy  = versiculoGuardado ? "— Mi versículo de hoy" : `— ${versBase.ref}`;

    return (
      <div style={{
        minHeight:"100vh",
        background:"linear-gradient(160deg, #0a0a0a 0%, #0f0c00 50%, #0a0a0a 100%)",
        display:"flex", flexDirection:"column",
        fontFamily:"system-ui, sans-serif", position:"relative", overflow:"hidden",
      }}>
        {/* Partículas decorativas */}
        {[...Array(6)].map((_,i) => (
          <div key={i} style={{
            position:"absolute",
            width: i%2===0 ? 1 : 2,
            height: [80,120,60,100,90,70][i],
            background:`linear-gradient(to bottom, transparent, #C9A84C${["44","33","55","22","44","33"][i]}, transparent)`,
            left:`${[8,20,40,60,78,92][i]}%`,
            top:`${[10,30,15,60,20,45][i]}%`,
            borderRadius:1,
          }}/>
        ))}

        {/* Contenido */}
        <div style={{flex:1, display:"flex", flexDirection:"column",
          alignItems:"center", justifyContent:"center", padding:"32px 24px"}}>

          {/* Símbolo */}
          <div style={{marginBottom:20, textAlign:"center"}}>
            <div style={{
              width:56, height:56, borderRadius:"50%",
              border:"1px solid #C9A84C55",
              display:"flex", alignItems:"center", justifyContent:"center",
              margin:"0 auto 12px",
              background:"radial-gradient(circle, #C9A84C18, transparent)",
              boxShadow:"0 0 20px #C9A84C22",
            }}>
              <span style={{fontSize:22}}>✝</span>
            </div>
            <div style={{fontSize:9, color:"#C9A84C88", letterSpacing:4}}>
              {fechaHoy.toUpperCase()}
            </div>
          </div>

          {/* Versículo del día */}
          <div style={{
            maxWidth:360, width:"100%",
            border:"1px solid #C9A84C33",
            borderRadius:2,
            background:"#C9A84C08",
            padding:"20px 20px 16px",
            marginBottom:20,
            position:"relative",
          }}>
            {/* Comillas decorativas */}
            <div style={{
              position:"absolute", top:-14, left:16,
              fontSize:40, color:"#C9A84C44",
              fontFamily:"Georgia, serif", lineHeight:1,
            }}>"</div>

            <p style={{
              fontSize:15, lineHeight:1.7, color:"#e8e0cc",
              textAlign:"center", margin:"8px 0 12px",
              fontStyle:"italic", fontWeight:300,
            }}>
              {versHoy}
            </p>
            <div style={{
              fontSize:10, color:"#C9A84C", letterSpacing:2,
              textAlign:"right", fontStyle:"normal",
            }}>
              {refHoy}
            </div>

            {/* Botón editar */}
            {!cargandoVers && (
              <button onClick={() => { setVersiculo(versiculoGuardado); setMostrarInput(v => !v); }}
                style={{
                  display:"block", margin:"10px auto 0",
                  fontSize:10, color:"#C9A84C88", background:"none",
                  border:"1px solid #C9A84C33", borderRadius:2,
                  padding:"4px 12px", cursor:"pointer",
                  letterSpacing:1, fontFamily:"inherit",
                }}>
                {mostrarInput ? "CANCELAR" : versiculoGuardado ? "EDITAR VERSÍCULO" : "ESCRIBIR VERSÍCULO DE HOY"}
              </button>
            )}

            {/* Input de versículo */}
            {mostrarInput && (
              <div style={{marginTop:12}}>
                <textarea
                  value={versiculo}
                  onChange={e => setVersiculo(e.target.value)}
                  placeholder="Escribí el versículo que el Señor puso en tu corazón hoy..."
                  style={{
                    width:"100%", boxSizing:"border-box",
                    background:"#0a0a0a", border:"1px solid #C9A84C44",
                    color:"#e8e0cc", borderRadius:2, padding:"10px",
                    fontSize:13, fontStyle:"italic", lineHeight:1.6,
                    resize:"none", height:80, outline:"none",
                    fontFamily:"inherit",
                  }}
                />
                <button onClick={guardarVersiculo}
                  style={{
                    width:"100%", marginTop:6, padding:"8px",
                    background:"#C9A84C", color:"#000",
                    border:"none", borderRadius:2, cursor:"pointer",
                    fontSize:11, letterSpacing:2, fontWeight:600,
                  }}>
                  GUARDAR
                </button>
              </div>
            )}
          </div>

          {/* Mensaje motivacional */}
          <div style={{
            maxWidth:360, width:"100%",
            padding:"16px 20px",
            marginBottom:28,
            textAlign:"center",
          }}>
            <div style={{
              fontSize:9, color:"#C9A84C", letterSpacing:3,
              marginBottom:10,
            }}>
              MENSAJE DE HOY
            </div>
            <p style={{
              fontSize:14, lineHeight:1.8, color:"#ccc",
              margin:0, fontWeight:300,
            }}>
              {MENSAJES_CRISTO[msgIdx]}
            </p>
          </div>

          {/* Botón COMENZAR */}
          <button onClick={handleComenzar}
            style={{
              width:"100%", maxWidth:300,
              padding:"16px",
              background:"linear-gradient(135deg, #C9A84C, #A8843C)",
              border:"none", borderRadius:2,
              color:"#000", fontSize:14,
              fontWeight:700, letterSpacing:4,
              cursor:"pointer",
              boxShadow:"0 0 30px #C9A84C44",
              fontFamily:"inherit",
              transition:"all .2s",
            }}
            onMouseOver={e=>e.target.style.boxShadow="0 0 50px #C9A84C77"}
            onMouseOut={e=>e.target.style.boxShadow="0 0 30px #C9A84C44"}>
            COMENZAR
          </button>

          <div style={{
            fontSize:9, color:"#333", letterSpacing:3,
            marginTop:20, textAlign:"center",
          }}>
            UN NUEVO COMIENZO · TAPAS 2
          </div>
        </div>
      </div>
    );
  }

  return null;
}

// ─── IMPORTS EXTRA PARA VIDA PERSONAL ───────────────────────────────────────
// getDoc ya importado, agregar si falta:
// ═══════════════════════════════════════════════════════════════════════════════
// MÓDULO: VIDA PERSONAL — "UN NUEVO COMIENZO" (TAPAS 2)
// Registro diario por semanas + resumen mensual 2026
// Colección Firestore: vida_personal/{mesId}/semanas/semana_{N}/dias/dia_{D}
// ═══════════════════════════════════════════════════════════════════════════════

// ── Paleta unificada — negro/dorado, un tono dorado distinto por pilar ────────
const VP_C = {
  fe:       { bg:"#0f0c00", border:"#C9A84C", text:"#C9A84C", dot:"#C9A84C", dim:"#C9A84C22", emoji:"✝️"  },
  trading:  { bg:"#001a0f", border:"#7AB85A", text:"#7AB85A", dot:"#7AB85A", dim:"#7AB85A22", emoji:"📈"  },
  hogar:    { bg:"#00091a", border:"#6FA3D4", text:"#6FA3D4", dot:"#6FA3D4", dim:"#6FA3D422", emoji:"🏠"  },
  fitness:  { bg:"#1a0500", border:"#C9724C", text:"#C9724C", dot:"#C9724C", dim:"#C9724C22", emoji:"🏋️"  },
  nutricion:{ bg:"#1a1000", border:"#D4A35C", text:"#D4A35C", dot:"#D4A35C", dim:"#D4A35C22", emoji:"🍗"  },
  vision:   { bg:"#0d0014", border:"#A07AC9", text:"#A07AC9", dot:"#A07AC9", dim:"#A07AC922", emoji:"🃏"  },
};

// ── 6 Pilares ─────────────────────────────────────────────────────────────────
const VP_PILARES = [
  { id:"fe", label:"Fe & Propósito", color:VP_C.fe, habitos:[
    { id:"jarvis",    label:"Jarvis Wake Up completado" },
    { id:"versiculo", label:"Meditación Salmos 119:97" },
    { id:"intencion", label:"Intención del día definida" },
  ], notaLabel:"Palabra o frase de meditación de hoy" },

  { id:"trading", label:"Finanzas & Trading", color:VP_C.trading, habitos:[
    { id:"mercado",   label:"Revisé el mercado antes de operar" },
    { id:"opere",     label:"Operación planificada ejecutada" },
    { id:"registro",  label:"Registré resultado / aprendizaje" },
    { id:"efectivo",  label:"Gestioné ingreso de efectivo (si corresponde)" },
  ], notaLabel:"Resultado o aprendizaje del día en trading", esTrading:true },

  { id:"hogar", label:"Hogar & Orden", color:VP_C.hogar, habitos:[
    { id:"orden_am",  label:"Ordené y limpié el espacio al levantarme" },
    { id:"heladera",  label:"Revisé heladera / stock de alimentos" },
    { id:"prep_manana",label:"Preparé el entorno para mañana" },
  ], notaLabel:"Tarea de hogar completada o pendiente hoy" },

  { id:"fitness", label:"Fitness", color:VP_C.fitness, habitos:[
    { id:"wod",        label:"Completé sesión de CrossFit / WOD" },
    { id:"hidratacion",label:"Hidratación adecuada durante el día" },
  ], notaLabel:"Cómo fue el entrenamiento / cómo me sentí", esFitness:true },

  { id:"nutricion", label:"Nutrición", color:VP_C.nutricion, habitos:[
    { id:"desayuno",   label:"Desayuno: avena + leche + banana + huevos" },
    { id:"tuppers_dia",label:"Comí mis tuppers preparados del día" },
    { id:"hidratacion_nutri", label:"Hidratación adecuada durante el día" },
  ], notaLabel:"Cómo fue la alimentación del día", esNutricion:true },

  { id:"vision", label:'"El Loco" — Visión', color:VP_C.vision, habitos:[
    { id:"accion",     label:"Realicé al menos UNA acción hacia mi visión" },
    { id:"gratitud",   label:"Escribí 1 cosa por la que estoy agradecido" },
    { id:"foco",       label:"No postergué lo importante por lo urgente" },
  ], notaLabel:"La acción más importante que hice hoy" },
];

// ═══════════════════════════════════════════════════════════════════════════════
// REFERENCIA CORPORAL — Cintura · % Grasa · Peso orientativo
// Calculado con fórmula US Navy (cintura - cuello, altura) para altura 1.80m,
// asumiendo cuello ~39cm (contextura atlética/hombros anchos). Es una aproximación
// (±3-4%) para ver TENDENCIA en el tiempo, no reemplaza plicómetro/DEXA/bioimpedancia.
// ═══════════════════════════════════════════════════════════════════════════════
const VP_REF_CORPORAL = [
  { cinturaMax:78,  bf:"6-8%",   cat:"Atlético extremo" },
  { cinturaMax:83,  bf:"9-13%",  cat:"Atlético" },
  { cinturaMax:88,  bf:"14-17%", cat:"Fitness" },
  { cinturaMax:93,  bf:"18-20%", cat:"Aceptable (bajo)" },
  { cinturaMax:98,  bf:"21-24%", cat:"Aceptable" },
  { cinturaMax:103, bf:"25-28%", cat:"Sobrepeso leve" },
  { cinturaMax:108, bf:"29-31%", cat:"Sobrepeso" },
  { cinturaMax:113, bf:"32-34%", cat:"Obesidad leve" },
  { cinturaMax:Infinity, bf:"35%+", cat:"Obesidad" },
];

// Fórmula US Navy: %grasa a partir de cintura, cuello y altura (cm)
function vpCalcularBF(cinturaCm, alturaCm=180, cuelloCm=39) {
  const dif = cinturaCm - cuelloCm;
  if (dif <= 0) return null;
  const denom = 1.0324 - 0.19077*Math.log10(dif) + 0.15456*Math.log10(alturaCm);
  return 495/denom - 450;
}

// ═══════════════════════════════════════════════════════════════════════════════
// TABLA DE REFERENCIA — resalta la fila donde cae la cintura registrada hoy
// ═══════════════════════════════════════════════════════════════════════════════
function VpTablaReferenciaCorporal({ cinturaActual, pesoActual }) {
  const [abierto, setAbierto] = useState(false);
  const cint = parseFloat(cinturaActual);
  const peso = parseFloat(pesoActual);
  const filaActiva = !isNaN(cint) ? VP_REF_CORPORAL.findIndex(r => cint <= r.cinturaMax) : -1;
  const bfExacto = !isNaN(cint) ? vpCalcularBF(cint) : null;
  const masaGrasa = (bfExacto!=null && !isNaN(peso)) ? peso * bfExacto/100 : null;
  const masaMagra = (bfExacto!=null && !isNaN(peso)) ? peso - masaGrasa : null;

  return (
    <div style={{border:`1px solid ${G.border}`,borderRadius:4,padding:"12px",background:G.surf,marginBottom:8}}>
      <div onClick={()=>setAbierto(a=>!a)}
        style={{display:"flex",justifyContent:"space-between",alignItems:"center",cursor:"pointer",
          touchAction:"manipulation",WebkitTapHighlightColor:"transparent"}}>
        <div style={{fontSize:9,color:G.gold,letterSpacing:2,fontFamily:"system-ui,sans-serif"}}>
          📐 REFERENCIA: CINTURA · % GRASA · COMPOSICIÓN
        </div>
        <div style={{fontSize:11,color:G.textDim}}>{abierto ? "▲" : "▼"}</div>
      </div>
      {abierto && (
        <>
          <div style={{marginTop:10,overflowX:"auto"}}>
            <table style={{width:"100%",borderCollapse:"collapse",fontSize:11,fontFamily:"system-ui,sans-serif"}}>
              <thead>
                <tr style={{borderBottom:`1px solid ${G.border}`}}>
                  <th style={{textAlign:"left",padding:"4px 6px",color:G.textDim,fontWeight:600}}>Cintura</th>
                  <th style={{textAlign:"left",padding:"4px 6px",color:G.textDim,fontWeight:600}}>% Grasa</th>
                  <th style={{textAlign:"left",padding:"4px 6px",color:G.textDim,fontWeight:600}}>Categoría</th>
                </tr>
              </thead>
              <tbody>
                {VP_REF_CORPORAL.map((r, i) => (
                  <tr key={i} style={{background: i===filaActiva ? `${G.gold}22` : "transparent",
                    borderBottom:`1px solid ${G.border}55`}}>
                    <td style={{padding:"5px 6px",color:i===filaActiva?G.gold:G.text,fontWeight:i===filaActiva?700:400,whiteSpace:"nowrap"}}>
                      {r.cinturaMax===Infinity ? `> ${VP_REF_CORPORAL[i-1].cinturaMax}cm` : `≤ ${r.cinturaMax}cm`}
                    </td>
                    <td style={{padding:"5px 6px",color:i===filaActiva?G.gold:G.textSec,whiteSpace:"nowrap"}}>{r.bf}</td>
                    <td style={{padding:"5px 6px",color:i===filaActiva?G.gold:G.textSec,whiteSpace:"nowrap"}}>{r.cat}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {bfExacto!=null && (
            <div style={{marginTop:10,padding:"10px",background:G.surf2,border:`1px solid ${G.gold}44`,borderRadius:4}}>
              <div style={{fontSize:11,color:G.gold,fontWeight:600,fontFamily:"system-ui,sans-serif"}}>
                Hoy ({cint}cm) → {VP_REF_CORPORAL[filaActiva]?.cat} · {bfExacto.toFixed(1)}% grasa estimado
              </div>
              {masaGrasa!=null && (
                <div style={{display:"flex",gap:16,marginTop:8}}>
                  <div>
                    <div style={{fontSize:9,color:G.textDim,fontFamily:"system-ui,sans-serif"}}>MASA GRASA</div>
                    <div style={{fontSize:15,fontWeight:700,color:G.text}}>{masaGrasa.toFixed(1)} kg</div>
                  </div>
                  <div>
                    <div style={{fontSize:9,color:G.textDim,fontFamily:"system-ui,sans-serif"}}>MASA MAGRA</div>
                    <div style={{fontSize:15,fontWeight:700,color:G.text}}>{masaMagra.toFixed(1)} kg</div>
                  </div>
                </div>
              )}
              {masaGrasa==null && (
                <div style={{fontSize:10,color:G.textDim,marginTop:6,fontFamily:"system-ui,sans-serif"}}>
                  Cargá tu peso corporal arriba para ver el desglose en kg de masa grasa y masa magra
                </div>
              )}
            </div>
          )}

          <div style={{fontSize:9,color:G.textDim,marginTop:8,lineHeight:1.5,fontFamily:"system-ui,sans-serif"}}>
            Calculado con fórmula US Navy (cintura–cuello–altura) para 1.80m, cuello ~39cm asumido.
            Aproximación (±3-4%) para ver tendencia — no reemplaza plicómetro/DEXA/bioimpedancia.
          </div>
        </>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// BASE DE EJERCICIOS — CrossFit (WOD) + Fuerza (rutina fija)
// ═══════════════════════════════════════════════════════════════════════════════
// tipo: "tiempo" (for time), "amrap" (rondas+reps), "fuerza" (peso x reps)
const VP_EJERCICIOS_CROSSFIT = [
  // Movimientos olímpicos / barra
  { id:"clean",          label:"Clean",                 unidad:"kg" },
  { id:"power_clean",    label:"Power Clean",            unidad:"kg" },
  { id:"clean_jerk",     label:"Clean & Jerk",           unidad:"kg" },
  { id:"snatch",         label:"Snatch",                 unidad:"kg" },
  { id:"power_snatch",   label:"Power Snatch",           unidad:"kg" },
  { id:"thruster",       label:"Thruster",                unidad:"kg" },
  { id:"front_squat",    label:"Front Squat",             unidad:"kg" },
  { id:"overhead_squat",  label:"Overhead Squat",          unidad:"kg" },
  { id:"push_press",     label:"Push Press",               unidad:"kg" },
  { id:"push_jerk",      label:"Push Jerk",                 unidad:"kg" },
  { id:"deadlift",       label:"Deadlift",                   unidad:"kg" },
  { id:"sumo_deadlift_hp",label:"Sumo Deadlift High Pull",     unidad:"kg" },
  // Gimnásticos
  { id:"pull_up",        label:"Pull-up",                unidad:"reps" },
  { id:"chest_to_bar",   label:"Chest-to-Bar",           unidad:"reps" },
  { id:"muscle_up",      label:"Muscle-up",              unidad:"reps" },
  { id:"toes_to_bar",    label:"Toes-to-Bar",            unidad:"reps" },
  { id:"push_up",        label:"Push-up",                unidad:"reps" },
  { id:"hspu",           label:"Handstand Push-up",       unidad:"reps" },
  { id:"handstand_walk", label:"Handstand Walk",         unidad:"m" },
  { id:"ring_dip",       label:"Ring Dip",                unidad:"reps" },
  { id:"pistol",         label:"Pistol Squat",           unidad:"reps" },
  { id:"burpee",         label:"Burpee",                  unidad:"reps" },
  { id:"burpee_box_jump",label:"Burpee Box Jump-over",     unidad:"reps" },
  { id:"box_jump",       label:"Box Jump",                unidad:"reps" },
  { id:"wall_ball",      label:"Wall Ball",               unidad:"kg" },
  { id:"kb_swing",       label:"KB Swing",                unidad:"kg" },
  { id:"double_under",   label:"Double Under",            unidad:"reps" },
  { id:"row",            label:"Row (cal/m)",             unidad:"cal" },
  { id:"bike",           label:"Bike (cal)",              unidad:"cal" },
  { id:"run",            label:"Run",                     unidad:"m" },
  { id:"air_squat",      label:"Air Squat",               unidad:"reps" },
  { id:"sit_up",         label:"Sit-up",                  unidad:"reps" },
  { id:"gtoh",           label:"Ground to Overhead",      unidad:"kg" },
  // WODs nombrados (benchmarks clásicos)
  { id:"wod_fran",       label:"Fran (21-15-9 Thruster/Pull-up)", unidad:"tiempo" },
  { id:"wod_grace",      label:"Grace (30 Clean & Jerk)",         unidad:"tiempo" },
  { id:"wod_helen",      label:"Helen (3RD Run/KB/Pull-up)",      unidad:"tiempo" },
  { id:"wod_diane",      label:"Diane (21-15-9 Deadlift/HSPU)",   unidad:"tiempo" },
  { id:"wod_amanda",     label:"Amanda (9-7-5 MU/Snatch)",        unidad:"tiempo" },
  { id:"wod_murph",      label:"Murph (Run+Pull/Push/Squat+Run)", unidad:"tiempo" },
  { id:"wod_cindy",      label:"Cindy (AMRAP Pull/Push/Squat)",   unidad:"amrap" },
  { id:"wod_mary",       label:"Mary (AMRAP HSPU/Pistol/Pull-up)",unidad:"amrap" },
  { id:"otro_wod",       label:"Otro WOD / personalizado",        unidad:"libre" },
];

const VP_EJERCICIOS_FUERZA = [
  { id:"sentadilla",       label:"Sentadilla (Back Squat)",  unidad:"kg" },
  { id:"sentadilla_frontal",label:"Sentadilla Frontal",       unidad:"kg" },
  { id:"press_banca",      label:"Press de Banca",           unidad:"kg" },
  { id:"press_militar",    label:"Press Militar",            unidad:"kg" },
  { id:"peso_muerto",      label:"Peso Muerto",               unidad:"kg" },
  { id:"peso_muerto_rumano",label:"Peso Muerto Rumano",        unidad:"kg" },
  { id:"remo_barra",       label:"Remo con Barra",            unidad:"kg" },
  { id:"dominadas_lastre", label:"Dominadas con Lastre",       unidad:"kg" },
  { id:"hip_thrust",       label:"Hip Thrust",                 unidad:"kg" },
  { id:"zancadas",         label:"Zancadas (Lunges)",          unidad:"kg" },
];

// Movimientos de barra/olímpicos que también aparecen en rutinas de EMOM/weightlifting
// (viven en VP_EJERCICIOS_CROSSFIT para no duplicar el historial de PRs, pero se
// muestran también acá para poder registrarlos desde la sección FUERZA — RUTINA)
const VP_EJERCICIOS_FUERZA_EXT = [
  ...VP_EJERCICIOS_FUERZA,
  ...VP_EJERCICIOS_CROSSFIT.filter(e =>
    ["clean","power_clean","clean_jerk","snatch","power_snatch","thruster","front_squat",
     "overhead_squat","push_press","push_jerk","sumo_deadlift_hp","kb_swing","wall_ball","gtoh"]
    .includes(e.id)
  ),
];

// Tipos de cardio libre — diferenciados de CrossFit (WOD) y Fuerza (rutina fija)
const VP_TIPOS_CARDIO = [
  { id:"correr", label:"🏃 Correr libre" },
  { id:"soga",   label:"🪢 Salto de soga" },
];

// ── Paths Firestore — registros y logros (globales, no atados a un día) ──────
function vpEjercicioPath(ejercicioId) {
  return `vida_personal/_ejercicios/historial/${ejercicioId}`;
}
function vpLogrosPath() {
  return `vida_personal/_logros/lista/actual`;
}

// ── Trofeos — catálogo visual por categoría ───────────────────────────────────
const VP_TROFEOS = {
  peso:      { emoji:"🏆", color:"#C9A84C", label:"Récord de Peso" },
  tiempo:    { emoji:"⏱️", color:"#6FA3D4", label:"Récord de Tiempo" },
  reps:      { emoji:"🔥", color:"#C9724C", label:"Récord de Reps" },
  rondas:    { emoji:"🌀", color:"#A07AC9", label:"Récord de Rondas" },
  fe:        { emoji:"✝️", color:"#C9A84C", label:"Hito de Fe" },
  manual:    { emoji:"⭐", color:"#7AB85A", label:"Logro Personal" },
  // ── Cardio ──────────────────────────────────────────────────────────────────
  distancia: { emoji:"🏃", color:"#4ABFB5", label:"Récord de Distancia" },
  ritmo:     { emoji:"⚡", color:"#D4C46F", label:"Mejor Ritmo" },
  saltos:    { emoji:"🪢", color:"#C97AC9", label:"Récord de Saltos" },
};

// Convierte "MM:SS" a segundos para comparar tiempos (menor = mejor)
function vpTiempoASegundos(str) {
  if (!str) return null;
  const m = str.match(/^(\d+):(\d{1,2})$/);
  if (m) return parseInt(m[1])*60 + parseInt(m[2]);
  const n = parseFloat(str);
  return isNaN(n) ? null : n;
}

// Soporta "MM:SS" y "H:MM:SS" — duraciones de cardio > 1h
function vpDuracionASegundos(str) {
  if (!str) return null;
  const hms = str.match(/^(\d+):(\d{1,2}):(\d{2})$/);
  if (hms) return parseInt(hms[1])*3600 + parseInt(hms[2])*60 + parseInt(hms[3]);
  const ms = str.match(/^(\d+):(\d{2})$/);
  if (ms)  return parseInt(ms[1])*60 + parseInt(ms[2]);
  const n = parseFloat(str);
  return isNaN(n) ? null : n;
}

// Formatea seg/km → "M'SS''/km"
function vpSegundosARitmo(segPorKm) {
  if (!segPorKm || segPorKm <= 0 || !isFinite(segPorKm)) return "—";
  const m = Math.floor(segPorKm / 60);
  const s = Math.round(segPorKm % 60).toString().padStart(2, "0");
  return `${m}'${s}''/km`;
}

// Paths Firestore para cardio y registros WearJoy
function vpCardioPath(tipoId)  { return `vida_personal/_ejercicios/historial/cardio_${tipoId}`; }
function vpWearjoyPath(tipoId) { return `vida_personal/_webjoy/sesiones/${tipoId}`; }

// Compara marca nueva vs mejor histórica y determina si es PR
// tipoMejor: "mayor" (peso/reps/rondas, más es mejor) o "menor" (tiempo, menos es mejor)
function vpEsRecordPersonal(valorNuevo, mejorAnterior, tipoMejor) {
  if (valorNuevo == null || isNaN(valorNuevo)) return false;
  if (mejorAnterior == null) return true; // primera carga = siempre logro
  return tipoMejor === "menor" ? valorNuevo < mejorAnterior : valorNuevo > mejorAnterior;
}

function vpFormatoFechaHora(ts) {
  const d = new Date(ts);
  return d.toLocaleDateString("es-AR",{day:"2-digit",month:"short",year:"numeric"}) +
    " · " + d.toLocaleTimeString("es-AR",{hour:"2-digit",minute:"2-digit"});
}

function vpDayPath(mesId, wIdx, dIdx) {
  return `vida_personal/${mesId}/semanas/semana_${wIdx+1}/dias/dia_${dIdx}`;
}

// ── Mapeo fecha real ↔ {mesId, wIdx, dIdx} ────────────────────────────────────
// Convención: Semana 1 = días 1-7 del mes, Semana 2 = días 8-14, etc.
// dIdx 0=Lunes...6=Domingo (alineado a DIAS), usando el día de calendario real.
const MESES_ID = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];

function fechaAVp(fecha) {
  const dia = fecha.getDate();             // 1-31
  const wIdx = Math.min(3, Math.floor((dia - 1) / 7)); // semana 1-4 (clamp semana 5+ a la 4)
  // getDay(): 0=Domingo..6=Sábado → convertir a 0=Lunes..6=Domingo
  const dowRaw = fecha.getDay();
  const dIdx = dowRaw === 0 ? 6 : dowRaw - 1;
  const mesId = `${MESES_ID[fecha.getMonth()]}_${fecha.getFullYear()}`;
  return { mesId, wIdx, dIdx };
}

function hoyVp() {
  return fechaAVp(new Date());
}

function vpVersiculoPath(mesId, wIdx, dIdx) {
  return `vida_personal/${mesId}/semanas/semana_${wIdx+1}/dias/dia_${dIdx}`;
}

// ── Stock de alimentos — se alimenta automáticamente desde Compras ──────────
function vpStockPath() {
  return `vida_personal/_stock/items/actual`;
}

// ── Recetas — base de platos con ingredientes e info nutricional ────────────
function vpRecetasPath() {
  return `vida_personal/_recetas/lista/actual`;
}

// ── Tuppers preparados — historial de lo que salió de Cocina, listo para comer ──
function vpTuppersPreparadosPath() {
  return `vida_personal/_tuppers/preparados/actual`;
}

// Unidades de medida disponibles para Stock/Compras
const VP_UNIDADES = [
  { id:"kg", label:"Kg" },
  { id:"u",  label:"U." },
  { id:"lts",label:"Lts" },
];

// Normaliza el nombre de un producto para agruparlo en Stock
// (ignora mayúsculas/espacios extra, así "Tomate" y "tomate " son el mismo item)
function vpNormalizarNombre(texto) {
  return texto.trim().toLowerCase().replace(/\s+/g," ");
}

// Sectores de compra que efectivamente alimentan el Stock de alimentos
// (Auto y Pendientes no son comida, así que no impactan en Stock/Nutrición)
const VP_SECTORES_ALIMENTO = ["verduleria","carniceria","supermercado"];

// Traduce errores técnicos de la llamada a la API a un mensaje honesto.
// "Failed to fetch" específicamente significa que el navegador bloqueó la
// petición antes de obtener respuesta (típicamente CORS) — pasa cuando la app
// corre en un dominio propio (ej: Vercel) en vez de dentro de claude.ai, porque
// ahí no hay credenciales ni proxy autorizado para llamar a la API directamente.
function vpMensajeErrorIA(e) {
  const msg = e?.message || "";
  if (msg.includes("Failed to fetch") || msg.includes("NetworkError") || e?.name === "TypeError") {
    return "La carga automática por IA solo funciona cuando esta app corre dentro de claude.ai. " +
      "Como está deployada en Vercel, el navegador no tiene permiso para llamar directo a la API " +
      "de Anthropic (bloqueo de seguridad del navegador). Cargá los datos manualmente abajo — funciona igual.";
  }
  return `No se pudo procesar el archivo: ${msg || "error desconocido"}. Cargá los datos manualmente abajo.`;
}

// Alias de columnas posibles en un Excel de tabla nutricional, para detectar
// automáticamente cuál es cuál sin importar el nombre exacto que uses.
const VP_ALIAS_COLUMNAS = {
  nombre: ["alimento","nombre","producto","ingrediente","item","alimento (100g en crudo)"],
  prot:   ["proteina","proteína","prot","protein","proteina (g)","proteína (g)"],
  kcal:   ["calorias","calorías","kcal","energia","energía","calorias (kcal)","energía (kcal)"],
  carbs:  ["carbohidratos","carbs","hidratos","hidratos de carbono","carbohidratos (g)"],
  grasas: ["grasa","grasas","fat","lipidos","lípidos","grasa (g)","grasas (g)"],
};

// Limpia un valor de celda que puede venir como número, texto con unidad ("23,7 g"),
// o con separador decimal coma. Devuelve null si no es interpretable como número.
function vpLimpiarNumeroExcel(v) {
  if (v == null || v === "") return null;
  if (typeof v === "number") return v;
  const s = String(v).replace(/[a-zA-Zé°%]/g,"").replace(",",".").trim();
  const n = parseFloat(s);
  return isNaN(n) ? null : n;
}

// Busca, dentro de una fila de encabezados, qué columna corresponde a cada campo
// nutricional, comparando contra los alias conocidos (insensible a mayúsculas/acentos).
function vpDetectarColumnas(filaEncabezados) {
  const normalizados = filaEncabezados.map(h => vpNormalizarNombre(String(h||"")));
  const mapeo = {};
  Object.entries(VP_ALIAS_COLUMNAS).forEach(([campo, alias]) => {
    for (let i=0; i<normalizados.length; i++) {
      if (alias.some(a => normalizados[i].includes(vpNormalizarNombre(a)))) {
        mapeo[campo] = i;
        break;
      }
    }
  });
  return mapeo;
}

// Parsea un archivo .xlsx/.xls/.csv completo (todas las hojas) y devuelve una lista
// de alimentos { nombre, prot, kcal, carbs, grasas }. Recorre cada hoja buscando,
// fila por fila, una fila de encabezados reconocible; una vez la encuentra, lee
// todas las filas de datos que sigan hasta que la fila de nombre quede vacía dos
// veces seguidas (así tolera bloques separados como tu Excel de pollo/verduras/frutas).
function vpParsearExcelNutricional(workbook) {
  const alimentos = [];
  workbook.SheetNames.forEach(sheetName => {
    const sheet = workbook.Sheets[sheetName];
    const filas = XLSX.utils.sheet_to_json(sheet, { header:1, defval:"" });

    let columnas = null;
    let vaciasSeguidas = 0;

    for (let i=0; i<filas.length; i++) {
      const fila = filas[i];
      if (!fila || fila.every(c=>String(c).trim()==="")) continue;

      // ¿Esta fila es un encabezado nuevo? (tiene al menos "nombre" + 1 campo numérico)
      const posiblesCols = vpDetectarColumnas(fila);
      if (posiblesCols.nombre != null && Object.keys(posiblesCols).length >= 2) {
        columnas = posiblesCols;
        vaciasSeguidas = 0;
        continue;
      }

      // Si todavía no detectamos columnas en esta hoja, seguimos buscando encabezado
      if (!columnas) continue;

      const nombre = String(fila[columnas.nombre]||"").trim();
      if (!nombre) { vaciasSeguidas++; if (vaciasSeguidas>=2) columnas=null; continue; }
      vaciasSeguidas = 0;

      const prot   = columnas.prot!=null   ? vpLimpiarNumeroExcel(fila[columnas.prot])   : null;
      const kcal   = columnas.kcal!=null   ? vpLimpiarNumeroExcel(fila[columnas.kcal])   : null;
      const carbs  = columnas.carbs!=null  ? vpLimpiarNumeroExcel(fila[columnas.carbs])  : null;
      const grasas = columnas.grasas!=null ? vpLimpiarNumeroExcel(fila[columnas.grasas]) : null;

      // Si no se pudo leer ningún valor numérico, no es una fila de datos válida
      // (puede ser una nota al pie, un título de sección, etc.)
      if (prot==null && kcal==null && carbs==null && grasas==null) continue;

      alimentos.push({
        nombre, prot: prot||0, kcal: kcal||0, carbs: carbs||0, grasas: grasas||0,
      });
    }
  });
  return alimentos;
}

// Mezcla una lista de alimentos nuevos dentro de la tabla existente.
// Regla de compatibilidad: si el nombre normalizado ya existe en la tabla,
// el registro existente se REEMPLAZA por completo con los datos nuevos
// (la carga más reciente siempre gana, sin generar duplicados como
// "Pechuga de Pollo" x2 con valores distintos). Si es un nombre nuevo, se agrega.
function vpFusionarAlimentos(tablaActual, alimentosNuevos) {
  let resultado = [...tablaActual];
  let agregados = 0, actualizados = 0;
  alimentosNuevos.forEach(al => {
    if (!al.nombre) return;
    const key = vpNormalizarNombre(al.nombre);
    const idx = resultado.findIndex(a => vpNormalizarNombre(a.nombre)===key);
    const item = {
      id: idx>=0 ? resultado[idx].id : `${Date.now()}_${Math.random().toString(36).slice(2,6)}`,
      nombre: al.nombre, prot: al.prot||0, kcal: al.kcal||0, carbs: al.carbs||0, grasas: al.grasas||0,
    };
    if (idx>=0) { resultado[idx] = item; actualizados++; }
    else { resultado.push(item); agregados++; }
  });
  return { tabla: resultado, agregados, actualizados };
}

// ═══════════════════════════════════════════════════════════════════════════════
// TABLA NUTRICIONAL — valores por 100g en crudo/fresco
// Semilla inicial desde TABLA_NUTRICIONAL.xlsx. Es completamente editable: se
// persiste en Firebase y se puede cargar manual o por foto/PDF con IA.
// ═══════════════════════════════════════════════════════════════════════════════
const VP_TABLA_NUTRICIONAL_SEED = [
  { id:"seed_1",  nombre:"Pechuga de Pollo (sin piel)", prot:23,   kcal:110, carbs:0,    grasas:1  },
  { id:"seed_2",  nombre:"Lomo / Solomillo Vacuno",      prot:22,   kcal:135, carbs:0,    grasas:5  },
  { id:"seed_3",  nombre:"Lomo de Cerdo",                prot:22,   kcal:145, carbs:0,    grasas:6  },
  { id:"seed_4",  nombre:"Solomillo de Cerdo",           prot:21,   kcal:120, carbs:0,    grasas:4  },
  { id:"seed_5",  nombre:"Carne picada (magra 5%)",      prot:21,   kcal:150, carbs:0,    grasas:5  },
  { id:"seed_6",  nombre:"Pechuga de Pollo (con piel)",  prot:20,   kcal:170, carbs:0,    grasas:9  },
  { id:"seed_7",  nombre:"Bife de Chorizo / Entrecot",   prot:20,   kcal:220, carbs:0,    grasas:15 },
  { id:"seed_8",  nombre:"Muslo de Pollo (sin piel)",    prot:19,   kcal:160, carbs:0,    grasas:9  },
  { id:"seed_9",  nombre:"Chuleta de Cerdo",             prot:19,   kcal:200, carbs:0,    grasas:12 },
  { id:"seed_10", nombre:"Alitas de Pollo (con piel)",   prot:18,   kcal:200, carbs:0,    grasas:15 },
  { id:"seed_11", nombre:"Tira de asado / Costilla",     prot:17,   kcal:280, carbs:0,    grasas:25 },
  { id:"seed_12", nombre:"Huevo",                        prot:13,   kcal:155, carbs:0,    grasas:11 },
  { id:"seed_13", nombre:"Panceta / Tocino",             prot:9,    kcal:540, carbs:0,    grasas:50 },
  { id:"seed_14", nombre:"Champiñones / Setas",          prot:3.1,  kcal:22,  carbs:3,    grasas:0  },
  { id:"seed_15", nombre:"Espinacas",                    prot:2.9,  kcal:23,  carbs:3.6,  grasas:0  },
  { id:"seed_16", nombre:"Brócoli",                      prot:2.8,  kcal:34,  carbs:7,    grasas:0  },
  { id:"seed_17", nombre:"Espárragos",                   prot:2.2,  kcal:20,  carbs:4,    grasas:0  },
  { id:"seed_18", nombre:"Papa",                         prot:2.0,  kcal:77,  carbs:17,   grasas:0  },
  { id:"seed_19", nombre:"Coliflor",                     prot:1.9,  kcal:25,  carbs:5,    grasas:0  },
  { id:"seed_20", nombre:"Zapallito verde (Calabacín)",  prot:1.2,  kcal:17,  carbs:3,    grasas:0  },
  { id:"seed_21", nombre:"Cebolla",                      prot:1.1,  kcal:40,  carbs:9,    grasas:0  },
  { id:"seed_22", nombre:"Morrón (Pimiento)",            prot:1.0,  kcal:20,  carbs:5,    grasas:0  },
  { id:"seed_21b",nombre:"Zanahoria",                    prot:0.9,  kcal:41,  carbs:10,   grasas:0.2},
  { id:"seed_28b",nombre:"Pan integral",                 prot:9,    kcal:250, carbs:45,   grasas:3  },
  { id:"seed_23", nombre:"Banana",                       prot:1.1,  kcal:89,  carbs:23,   grasas:0  },
  { id:"seed_24", nombre:"Naranja",                      prot:0.9,  kcal:47,  carbs:12,   grasas:0  },
  { id:"seed_25", nombre:"Frutillas (Fresas)",           prot:0.7,  kcal:32,  carbs:8,    grasas:0  },
  { id:"seed_26", nombre:"Pera",                         prot:0.4,  kcal:57,  carbs:15,   grasas:0  },
  { id:"seed_27", nombre:"Manzana",                      prot:0.3,  kcal:52,  carbs:14,   grasas:0  },
  { id:"seed_28", nombre:"Avena",                        prot:13,   kcal:389, carbs:66,   grasas:7  },
  { id:"seed_29", nombre:"Leche entera",                 prot:3.2,  kcal:61,  carbs:4.8,  grasas:3.3},
  { id:"seed_30", nombre:"Verduras mix",                 prot:2,    kcal:30,  carbs:5,    grasas:0  },
];

function vpTablaNutricionalPath() {
  return `vida_personal/_tabla_nutricional/items/actual`;
}

// Caché en memoria — se llena la primera vez que algo la necesita (lazy load).
// Cualquier edición desde la pantalla de gestión actualiza esta misma referencia,
// así el auto-cálculo de Recetas siempre usa la versión más reciente sin re-pedir a Firebase.
let vpTablaNutricionalCache = null;
let vpTablaNutricionalCargando = null;

async function vpCargarTablaNutricional() {
  if (vpTablaNutricionalCache) return vpTablaNutricionalCache;
  if (vpTablaNutricionalCargando) return vpTablaNutricionalCargando;
  vpTablaNutricionalCargando = (async () => {
    if (!firebaseOk) { vpTablaNutricionalCache = VP_TABLA_NUTRICIONAL_SEED; return vpTablaNutricionalCache; }
    try {
      const snap = await getDoc(doc(db, vpTablaNutricionalPath()));
      vpTablaNutricionalCache = snap.exists() && (snap.data().items||[]).length>0
        ? snap.data().items : VP_TABLA_NUTRICIONAL_SEED;
    } catch(e) {
      vpTablaNutricionalCache = VP_TABLA_NUTRICIONAL_SEED;
    }
    return vpTablaNutricionalCache;
  })();
  return vpTablaNutricionalCargando;
}

async function vpGuardarTablaNutricional(nuevaTabla) {
  vpTablaNutricionalCache = nuevaTabla; // actualiza la caché al instante
  if (!firebaseOk) return;
  try { await setDoc(doc(db, vpTablaNutricionalPath()), { items: nuevaTabla }); } catch(e) {}
}

// Sinónimos comunes para mejorar el matching (clave: lo que escribís → valor: nombre en la tabla)
const VP_SINONIMOS_NUTRICION = {
  "pollo":"Pechuga de Pollo (sin piel)", "pechuga de pollo":"Pechuga de Pollo (sin piel)",
  "carne":"Lomo / Solomillo Vacuno", "carne picada":"Carne picada (magra 5%)",
  "huevos":"Huevo", "huevo":"Huevo",
  "papa":"Papa", "papas":"Papa", "patata":"Papa", "patatas":"Papa",
  "verdura":"Verduras mix", "verduras":"Verduras mix",
  "banana":"Banana", "bananas":"Banana",
  "avena":"Avena",
  "leche":"Leche entera",
  "cebolla":"Cebolla", "cebollas":"Cebolla",
  "zanahoria":"Zanahoria", "zanahorias":"Zanahoria",
  "pan integral":"Pan integral", "pan":"Pan integral",
  "morron":"Morrón (Pimiento)", "morrón":"Morrón (Pimiento)", "pimiento":"Morrón (Pimiento)",
  "brocoli":"Brócoli", "brócoli":"Brócoli",
};

// Busca el alimento más parecido en la tabla nutricional (match exacto → sinónimo → substring).
// Usa la caché en memoria — si todavía no se cargó, devuelve null (el llamador debe
// haber llamado vpCargarTablaNutricional() antes, normalmente al montar la pantalla).
function vpBuscarAlimento(nombreIngrediente) {
  const tabla = vpTablaNutricionalCache || VP_TABLA_NUTRICIONAL_SEED;
  const key = vpNormalizarNombre(nombreIngrediente);
  // 1. Match exacto
  let match = tabla.find(a => vpNormalizarNombre(a.nombre)===key);
  if (match) return match;
  // 2. Sinónimo directo
  if (VP_SINONIMOS_NUTRICION[key]) {
    match = tabla.find(a => a.nombre===VP_SINONIMOS_NUTRICION[key]);
    if (match) return match;
  }
  // 3. Substring — el ingrediente contiene o está contenido en el nombre de la tabla
  match = tabla.find(a => {
    const an = vpNormalizarNombre(a.nombre);
    return an.includes(key) || key.includes(an.split(" (")[0]);
  });
  return match || null;
}

// Calcula la info nutricional de un ingrediente según su cantidad real (no 100g)
// unidad "kg" → cantidad en kg, se convierte a gramos para el cálculo (base es por 100g)
// unidad "u" → unidad, intenta asumir un peso promedio razonable; "lts" → asume como kg
function vpCalcularNutricionIngrediente(nombreIngrediente, cantidad, unidad) {
  const alimento = vpBuscarAlimento(nombreIngrediente);
  if (!alimento || cantidad == null) return null;

  let gramos;
  if (unidad === "kg" || unidad === "lts") gramos = cantidad * 1000;
  else gramos = cantidad * 100; // unidades sueltas (ej: huevos) — aproximación 100g c/u

  const factor = gramos / 100;
  return {
    kcal: alimento.kcal * factor,
    carbs: alimento.carbs * factor,
    prot: alimento.prot * factor,
    grasas: alimento.grasas * factor,
    encontrado: true,
    alimentoUsado: alimento.nombre,
  };
}

// Determina cuál es el macronutriente dominante de un alimento (por aporte calórico
// a igual peso: carbs y proteína aportan 4 kcal/g, grasa 9 kcal/g)
function vpMacroDominante(alimento) {
  const aportes = {
    carbs:  alimento.carbs  * 4,
    prot:   alimento.prot   * 4,
    grasas: alimento.grasas * 9,
  };
  return Object.entries(aportes).sort((a,b)=>b[1]-a[1])[0][0]; // "carbs" | "prot" | "grasas"
}

// Dado un ingrediente y cuánto FALTA para cubrir el objetivo (restante, ya descontando
// lo que aportan los demás ingredientes), calcula la cantidad de ESTE ingrediente que
// cerraría ese faltante, usando su macro dominante como referencia de ajuste.
// Devuelve la cantidad en la unidad pedida (kg/lts → gramos/1000, u → gramos/100).
function vpCantidadSugeridaParaObjetivo(nombreIngrediente, unidad, restante) {
  const alimento = vpBuscarAlimento(nombreIngrediente);
  if (!alimento) return null;
  const dominante = vpMacroDominante(alimento);
  const valorPor100g = alimento[dominante];
  if (!valorPor100g || valorPor100g <= 0) return null;
  const faltante = Math.max(0, restante[dominante] || 0);
  const gramosNecesarios = (faltante / valorPor100g) * 100;
  const cantidad = (unidad === "kg" || unidad === "lts") ? gramosNecesarios/1000 : gramosNecesarios/100;
  return { cantidad, dominante, gramosNecesarios };
}

// Agrupa todos los alimentos de la tabla nutricional según su macro dominante
function vpAgruparAlimentosPorMacro(tabla) {
  const grupos = { carbs:[], prot:[], grasas:[] };
  tabla.forEach(a => { grupos[vpMacroDominante(a)].push(a.nombre); });
  grupos.carbs.sort((a,b)=>a.localeCompare(b,"es"));
  grupos.prot.sort((a,b)=>a.localeCompare(b,"es"));
  grupos.grasas.sort((a,b)=>a.localeCompare(b,"es"));
  return grupos;
}

// Selector de ingrediente — desplegable agrupado por macro dominante (carbos/prot/grasas),
// tomado de la tabla nutricional. Si el nombre cargado no coincide con nada de la tabla
// (ingrediente propio, no catalogado), cae solo en modo texto libre.
function VpSelectorIngrediente({ value, onChange }) {
  const tabla = vpTablaNutricionalCache || VP_TABLA_NUTRICIONAL_SEED;
  const grupos = vpAgruparAlimentosPorMacro(tabla);
  const key = vpNormalizarNombre(value||"");
  const coincideExacto = !!value && tabla.some(a=>vpNormalizarNombre(a.nombre)===key);
  const [modoManual, setModoManual] = useState(!!value && !coincideExacto);

  if (modoManual) {
    return (
      <div style={{display:"flex",gap:2,flex:2}}>
        <input value={value} onChange={e=>onChange(e.target.value)}
          placeholder="Ingrediente" style={{...S.inp(false),flex:1}}/>
        <button onClick={()=>setModoManual(false)} title="Elegir de la lista"
          style={{background:"none",border:`1px solid ${G.border}`,borderRadius:3,
            color:G.textDim,fontSize:11,cursor:"pointer",padding:"0 6px",flexShrink:0}}>
          ☰
        </button>
      </div>
    );
  }
  return (
    <select value={coincideExacto?value:""} onChange={e=>{
        if (e.target.value==="__manual__") { setModoManual(true); onChange(""); }
        else onChange(e.target.value);
      }}
      style={{...S.inp(false),flex:2,cursor:"pointer"}}>
      <option value="" disabled>Elegir ingrediente…</option>
      <option value="__manual__">✍️ Otro (escribir)</option>
      <optgroup label="🍞 Carbohidratos">
        {grupos.carbs.map(n=><option key={n} value={n}>{n}</option>)}
      </optgroup>
      <optgroup label="🍗 Proteínas">
        {grupos.prot.map(n=><option key={n} value={n}>{n}</option>)}
      </optgroup>
      <optgroup label="🥑 Grasas">
        {grupos.grasas.map(n=><option key={n} value={n}>{n}</option>)}
      </optgroup>
    </select>
  );
}

// ── Notas persistentes por pilar — viven fuera del día, no se pisan ─────────
// Cada pilar tiene su propia colección de notas (texto + fecha), independiente
// del registro diario de hábitos. Sirven para recordar cosas entre días.
function vpNotasPath(pilarId) {
  return `vida_personal/_notas/${pilarId}/lista`;
}

// ── Calcular racha de días consecutivos con al menos 1 hábito marcado ────────
// Recorre hacia atrás desde hoy. Se detiene en el primer día sin registro o sin
// ningún hábito del pilar marcado. Tope de búsqueda: 90 días, para no disparar
// cientos de lecturas si nunca se registró nada.
async function calcularRacha(pilarId) {
  if (!firebaseOk) return 0;
  let racha = 0;
  let cursor = new Date();
  for (let i = 0; i < 90; i++) {
    const { mesId, wIdx, dIdx } = fechaAVp(cursor);
    try {
      const snap = await getDoc(doc(db, vpDayPath(mesId, wIdx, dIdx)));
      if (!snap.exists()) break;
      const pilares = snap.data().pilares || {};
      const habitos = pilares[pilarId]?.habitos || {};
      const comp = Object.values(habitos).filter(Boolean).length;
      if (comp === 0) break;
      racha++;
      cursor.setDate(cursor.getDate() - 1);
    } catch(e) { break; }
  }
  return racha;
}

// ═══════════════════════════════════════════════════════════════════════════════
// NOTAS PERSISTENTES POR PILAR — agregar, editar, eliminar. No se pisan entre días.
// Viven en su propio documento Firebase (independiente del registro diario),
// así que una nota de hace 3 semanas sigue ahí hasta que la borres a propósito.
// ═══════════════════════════════════════════════════════════════════════════════
function VpNotasPilar({ pilar }) {
  const c = pilar.color;
  const [notas, setNotas]   = useState([]); // [{ id, texto, fecha }]
  const [nuevo, setNuevo]   = useState("");
  const [editId, setEditId] = useState(null);
  const [editTxt, setEditTxt] = useState("");
  const [abierto, setAbierto] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saveStatus, setSaveStatus] = useState("idle");

  useEffect(() => {
    if (!firebaseOk) { setLoading(false); return; }
    getDoc(doc(db, vpNotasPath(pilar.id))).then(snap => {
      setNotas(snap.exists() ? snap.data().notas || [] : []);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [pilar.id]);

  async function persistir(nuevaLista) {
    setNotas(nuevaLista);
    if (!firebaseOk) return;
    setSaveStatus("saving");
    try {
      await setDoc(doc(db, vpNotasPath(pilar.id)), { notas: nuevaLista });
      setSaveStatus("saved");
      setTimeout(() => setSaveStatus("idle"), 1500);
    } catch(e) { setSaveStatus("error"); }
  }

  function agregar() {
    const texto = nuevo.trim();
    if (!texto) return;
    const item = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2,6)}`,
      texto,
      fecha: new Date().toLocaleDateString("es-AR",{day:"2-digit",month:"2-digit",year:"2-digit"}),
    };
    persistir([item, ...notas]); // más reciente arriba
    setNuevo("");
  }

  function empezarEdicion(n) {
    setEditId(n.id);
    setEditTxt(n.texto);
  }

  function guardarEdicion() {
    const texto = editTxt.trim();
    if (!texto) { setEditId(null); return; }
    persistir(notas.map(n => n.id===editId ? { ...n, texto } : n));
    setEditId(null);
  }

  function eliminar(id) {
    persistir(notas.filter(n => n.id !== id));
    if (editId === id) setEditId(null);
  }

  return (
    <div style={{border:`1px solid ${G.border}`,borderRadius:4,padding:"12px",background:G.surf,marginBottom:8}}>
      <div onClick={() => setAbierto(v => !v)}
        style={{display:"flex",justifyContent:"space-between",alignItems:"center",cursor:"pointer"}}>
        <div style={{fontSize:9,color:G.gold,letterSpacing:2}}>
          NOTAS GUARDADAS {notas.length > 0 && `(${notas.length})`}
        </div>
        <div style={{display:"flex",alignItems:"center",gap:8}}>
          {saveStatus==="saving" && (
            <span style={{fontSize:9,color:G.gold,letterSpacing:.5}}>GUARDANDO…</span>
          )}
          <span style={{fontSize:11,color:G.textDim,transform:abierto?"rotate(90deg)":"none",
            transition:"transform .2s",display:"inline-block"}}>›</span>
        </div>
      </div>

      {abierto && (
        <div style={{marginTop:10}}>
          {/* Agregar nota nueva */}
          <div style={{display:"flex",gap:6,marginBottom:10}}>
            <input value={nuevo} onChange={e=>setNuevo(e.target.value)}
              onKeyDown={e=>e.key==="Enter"&&agregar()}
              placeholder="Nueva nota para recordar..."
              style={{...S.inp(false),fontFamily:"system-ui,sans-serif"}}/>
            <button onClick={agregar}
              style={{padding:"8px 14px",borderRadius:3,background:c.dot,
                border:"none",color:G.bg,fontSize:16,cursor:"pointer",fontWeight:700,lineHeight:1}}>
              +
            </button>
          </div>

          {loading ? (
            <div style={{fontSize:10,color:G.textDim,textAlign:"center",padding:10,letterSpacing:1}}>
              CARGANDO...
            </div>
          ) : notas.length === 0 ? (
            <div style={{fontSize:11,color:G.textDim,textAlign:"center",padding:14,fontFamily:"system-ui,sans-serif"}}>
              Sin notas guardadas todavía. Agregá la primera arriba.
            </div>
          ) : (
            notas.map(n => (
              <div key={n.id}
                style={{border:`1px solid ${c.border}33`,borderRadius:3,padding:"9px 10px",
                  marginBottom:5,background:c.bg}}>
                {editId === n.id ? (
                  <div>
                    <textarea value={editTxt} onChange={e=>setEditTxt(e.target.value)}
                      autoFocus
                      style={{...S.inp(false),height:56,resize:"none",fontFamily:"system-ui,sans-serif",marginBottom:6}}/>
                    <div style={{display:"flex",gap:6}}>
                      <button onClick={guardarEdicion}
                        style={{flex:1,padding:"6px",borderRadius:3,background:c.dot,
                          border:"none",color:G.bg,fontSize:11,fontWeight:700,cursor:"pointer"}}>
                        Guardar
                      </button>
                      <button onClick={()=>setEditId(null)}
                        style={{flex:1,padding:"6px",borderRadius:3,background:G.surf2,
                          border:`1px solid ${G.border}`,color:G.textSec,fontSize:11,cursor:"pointer"}}>
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div style={{display:"flex",alignItems:"flex-start",gap:8}}>
                    <div style={{flex:1,minWidth:0}}>
                      <div style={{fontSize:12,color:c.text,lineHeight:1.5,fontFamily:"system-ui,sans-serif",
                        wordBreak:"break-word"}}>
                        {n.texto}
                      </div>
                      <div style={{fontSize:9,color:G.textDim,marginTop:4,letterSpacing:.5}}>
                        {n.fecha}
                      </div>
                    </div>
                    <div style={{display:"flex",gap:4,flexShrink:0}}>
                      <button onClick={()=>empezarEdicion(n)}
                        style={{background:"none",border:"none",color:c.text,fontSize:13,
                          cursor:"pointer",padding:"2px 4px",opacity:.7}}>
                        ✎
                      </button>
                      <button onClick={()=>eliminar(n.id)}
                        style={{background:"none",border:"none",color:G.textDim,fontSize:15,
                          cursor:"pointer",padding:"2px 4px",lineHeight:1}}>
                        ×
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// LISTA DE COMPRAS — agregar, tachar, eliminar. Transversal a los 5 pilares.
// ═══════════════════════════════════════════════════════════════════════════════
// ── Sectores de compras ────────────────────────────────────────────────────
const VP_SECTORES_COMPRA = [
  { id:"verduleria",   label:"Verdulería",    emoji:"🥦", color:"#7AB85A" },
  { id:"carniceria",   label:"Carnicería",    emoji:"🥩", color:"#C9724C" },
  { id:"supermercado", label:"Supermercado",  emoji:"🛒", color:"#6FA3D4" },
  { id:"auto",         label:"Auto",          emoji:"🚗", color:"#A07AC9" },
  { id:"pendientes",   label:"Pendientes",    emoji:"📌", color:"#C9A84C" },
  // Solo para gastos sueltos (botón "+ Gasto"): no aparecen como pestañas de la lista de compras
  { id:"comida_afuera", label:"Comida afuera", emoji:"🍔", color:"#D98E4C", soloGasto:true },
  { id:"salud",         label:"Salud",         emoji:"💊", color:"#5FB38A", soloGasto:true },
  { id:"salidas",       label:"Salidas",       emoji:"🎉", color:"#C96FA8", soloGasto:true },
  { id:"otros",         label:"Varios",        emoji:"📦", color:"#8A8A8A", soloGasto:true },
  { id:"imprevistos",   label:"Imprevistos",   emoji:"⚠️", color:"#B5A04C", soloGasto:true },
  // Gastos de la casa de Ituzaingó (impuestos, arreglos): no cuentan como gastos de vida
  { id:"casa_ituzaingo", label:"Casa Ituzaingó", emoji:"🏡", color:"#6FA3A0", soloGasto:true },
];

// ── Helpers de tiempo para compras ───────────────────────────────────────────
// ID de la semana actual como "2026-W27" (ISO week-like, basado en domingo)
function vpSemanaId(ts) {
  const d = ts ? new Date(ts) : new Date();
  const ini = new Date(d); ini.setDate(d.getDate() - d.getDay()); ini.setHours(0,0,0,0);
  return ini.toISOString().slice(0,10); // "2026-06-29" (domingo de la semana)
}
function vpMesId(ts) {
  const d = ts ? new Date(ts) : new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}`;
}
function vpDiaNombre(ts) {
  const d = ts ? new Date(ts) : new Date();
  return ["Dom","Lun","Mar","Mié","Jue","Vie","Sáb"][d.getDay()];
}
function vpFechaCorta(ts) {
  const d = new Date(ts);
  return `${d.getDate()}/${d.getMonth()+1}`;
}
// ¿El timestamp corresponde al día calendario de hoy?
function vpEsHoy(ts) {
  if (!ts) return false;
  const d = new Date(ts), hoy = new Date();
  return d.getFullYear()===hoy.getFullYear() && d.getMonth()===hoy.getMonth() && d.getDate()===hoy.getDate();
}
function vpSemanaActual() {
  const d = new Date();
  const ini = new Date(d); ini.setDate(d.getDate() - d.getDay()); ini.setHours(0,0,0,0);
  return ini.getTime();
}
function vpMesActualTs() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}
// Paths de compras
function vpComprasActivasPath()  { return `vida_personal/_compras/activos/lista`; }
function vpComprasSemanaPath(sid) { return `vida_personal/_compras/semanas/${sid}`; }
function vpComprasMesPath(mid)    { return `vida_personal/_compras/meses/${mid}`; }

// Registra un gasto (compra tildada o gasto suelto) en el historial semanal y mensual.
// Devuelve los documentos actualizados. Avisa a las pantallas abiertas con el evento "vp-gasto".
async function vpArchivarGasto(item, ts) {
  if (!firebaseOk) return null;
  const sid  = vpSemanaId(ts);
  const mid  = vpMesId(ts);
  const dia  = vpDiaNombre(ts);
  const monto = item.monto || 0;

  const snapS = await getDoc(doc(db, vpComprasSemanaPath(sid)));
  const sem = snapS.exists() ? snapS.data() : { sid, dias:{}, total:0 };
  sem.dias = sem.dias || {};
  const diaData = sem.dias[dia] || { items:[], total:0 };
  diaData.items = [...(diaData.items||[]), {
    texto:item.texto, cantidad:item.cantidad ?? null, unidad:item.unidad ?? null,
    monto, sector:item.sector, ts,
  }];
  diaData.total = (diaData.total||0) + monto;
  sem.dias[dia] = diaData;
  sem.total = (sem.total||0) + monto;
  await setDoc(doc(db, vpComprasSemanaPath(sid)), sem);

  const snapM = await getDoc(doc(db, vpComprasMesPath(mid)));
  const mes = snapM.exists() ? snapM.data() : { mid, semanas:{}, total:0 };
  mes.semanas = mes.semanas || {};
  mes.semanas[sid] = mes.semanas[sid] || { total:0, cantItems:0 };
  mes.semanas[sid].total = (mes.semanas[sid].total||0) + monto;
  mes.semanas[sid].cantItems = (mes.semanas[sid].cantItems||0) + 1;
  mes.semanas[sid].sid = sid;
  mes.total = (mes.total||0) + monto;
  await setDoc(doc(db, vpComprasMesPath(mid)), mes);

  try { window.dispatchEvent(new CustomEvent("vp-gasto", { detail:{ sid, mid, sem, mes } })); } catch(e) {}
  return { sid, mid, sem, mes };
}

function VpListaCompras({ onBack, onAbrirStock, onAbrirFijos }) {
  // ── Items activos (pendientes de comprar o comprados recientemente) ──────────
  const [items, setItems] = useState([]);
  // ── Historial de la semana actual ────────────────────────────────────────────
  const [semanaActual, setSemanaActual] = useState(null);
  // ── Historial del mes actual (resumen de semanas) ────────────────────────────
  const [mesActual, setMesActual] = useState(null);
  // ── Semanas y meses pasados para el historial ────────────────────────────────
  const [semanasHist, setSemanasHist] = useState([]);
  const [mesesHist, setMesesHist] = useState([]);
  const [vistaHistorial, setVistaHistorial] = useState(null); // "semanas" | "meses" | null
  const [semanaExpandidaId, setSemanaExpandidaId] = useState(null);
  const [detalleSemanasCache, setDetalleSemanasCache] = useState({}); // sid -> datos completos de la semana
  const [saveStatus, setSaveStatus] = useState("idle");
  const [loading, setLoading] = useState(true);
  // ── UI ───────────────────────────────────────────────────────────────────────
  const [nuevo, setNuevo] = useState("");
  const [cantidadNueva, setCantidadNueva] = useState("");
  const [unidadNueva, setUnidadNueva] = useState("kg");
  const [sectorActivo, setSectorActivo] = useState("todos");
  const [sectorNuevo, setSectorNuevo] = useState("supermercado");
  const [tabCompras, setTabComprasRaw] = useState(() => { try { return sessionStorage.getItem("vp_compras_tab") || "lista"; } catch(e) { return "lista"; } });
  function setTabCompras(t) { setTabComprasRaw(t); try { sessionStorage.setItem("vp_compras_tab", t); } catch(e) {} }
  const [precioDe, setPrecioDe] = useState(null);   // id del item al que se le está pidiendo el precio
  const [precioTxt, setPrecioTxt] = useState("");
  const [verComprados, setVerComprados] = useState(false);
  const [verTodosGastos, setVerTodosGastos] = useState(false);

  const sidActual = vpSemanaId();
  const midActual = vpMesId();
  // ── Gastos fijos del hogar (suman al gasto mensual y al ranking por categoría) ──
  const gfEst = useGastosFijos(midActual);
  const [compraPorSector, setCompraPorSector] = useState({}); // total del mes por sector de compras

  // Total del mes por sector: se arma leyendo las semanas del mes (solo ítems de este mes)
  useEffect(() => {
    if (!firebaseOk || !mesActual) return;
    let vivo = true;
    const sids = Object.keys(mesActual.semanas || {});
    Promise.all(sids.map(sid => getDoc(doc(db, vpComprasSemanaPath(sid))))).then(snaps => {
      const tot = {};
      snaps.forEach(sn => {
        if (!sn.exists()) return;
        Object.values(sn.data().dias || {}).forEach(d => (d.items || []).forEach(it => {
          if (it.ts && vpMesId(it.ts) !== midActual) return;
          tot[it.sector] = (tot[it.sector] || 0) + (it.monto || 0);
        }));
      });
      if (vivo) setCompraPorSector(tot);
    }).catch(() => {});
    return () => { vivo = false; };
  }, [mesActual?.total]);

  // ── Carga inicial ────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!firebaseOk) { setLoading(false); return; }
    Promise.all([
      getDoc(doc(db, vpComprasActivasPath())),
      getDoc(doc(db, vpComprasSemanaPath(sidActual))),
      getDoc(doc(db, vpComprasMesPath(midActual))),
    ]).then(([snapA, snapS, snapM]) => {
      const itemsCargados = snapA.exists() ? snapA.data().items || [] : [];
      // Lo comprado en días anteriores ya quedó anclado en su día dentro del historial
      // semanal/mensual (archivarCompra). Acá solo dejamos en la lista activa lo pendiente
      // (sin tildar) y lo comprado hoy — así abajo no se van acumulando compras viejas.
      const itemsLimpios = itemsCargados.filter(it => !it.comprado || vpEsHoy(it.fechaComprado));
      setItems(itemsLimpios);
      if (itemsLimpios.length !== itemsCargados.length && firebaseOk) {
        setDoc(doc(db, vpComprasActivasPath()), { items: itemsLimpios }).catch(()=>{});
      }
      setSemanaActual(snapS.exists() ? snapS.data() : { sid:sidActual, dias:{}, total:0 });
      setMesActual(snapM.exists() ? snapM.data() : { mid:midActual, semanas:{}, total:0 });
      setLoading(false);
    }).catch(() => setLoading(false));
  }, []);

  // ── Persistir lista activa ────────────────────────────────────────────────────
  async function persistirActivos(nuevaLista) {
    setItems(nuevaLista);
    if (!firebaseOk) return;
    setSaveStatus("saving");
    try {
      await setDoc(doc(db, vpComprasActivasPath()), { items: nuevaLista });
      setSaveStatus("saved"); setTimeout(()=>setSaveStatus("idle"),1500);
    } catch(e) { setSaveStatus("error"); }
  }

  // ── Archivar un item comprado en el registro semanal/mensual ─────────────────
  async function archivarCompra(item, ts) {
    await vpArchivarGasto(item, ts); // el evento "vp-gasto" actualiza semana/mes en pantalla
  }

  // Refrescar totales cuando se registra un gasto (desde acá o desde el botón "+ Gasto")
  useEffect(() => {
    function alGasto(e) {
      const d = e.detail || {};
      if (d.sid === sidActual) setSemanaActual({ ...d.sem });
      if (d.mid === midActual) setMesActual({ ...d.mes });
    }
    window.addEventListener("vp-gasto", alGasto);
    return () => window.removeEventListener("vp-gasto", alGasto);
  }, []);

  // ── Cargar historial de semanas/meses pasados ────────────────────────────────
  async function cargarHistorialSemanas() {
    if (!firebaseOk) return;
    // Generamos los IDs de las últimas 8 semanas (incluyendo la actual)
    const sids = [];
    for (let i=0; i<8; i++) {
      const d = new Date(); d.setDate(d.getDate() - (d.getDay() + 7*i));
      d.setHours(0,0,0,0); sids.push(vpSemanaId(d.getTime()));
    }
    const snaps = await Promise.all(sids.map(sid => getDoc(doc(db, vpComprasSemanaPath(sid)))));
    setSemanasHist(snaps.filter(s=>s.exists()).map(s=>s.data()).filter(s=>s.sid!==sidActual));
  }

  async function cargarHistorialMeses() {
    const mids = [];
    for (let i=1; i<=6; i++) {
      const d = new Date(); d.setMonth(d.getMonth()-i);
      mids.push(vpMesId(d.getTime()));
    }
    const [snaps, fijos] = await Promise.all([
      firebaseOk ? Promise.all(mids.map(mid => getDoc(doc(db, vpComprasMesPath(mid))))) : Promise.resolve(mids.map(()=>null)),
      gfCargarMeses(mids),
    ]);
    // Cada mes = compras + gastos fijos pagados
    const lista = mids.map((mid,i) => {
      const base = snaps[i] && snaps[i].exists() ? snaps[i].data() : null;
      const fj = fijos[mid];
      if (!base && !(fj && fj.total>0)) return null;
      const b = base || { mid, semanas:{}, total:0 };
      return { ...b, mid, totalCompras:b.total||0, fijosTotal:fj?.total||0, fijosLista:fj?.lista||[],
        total:(b.total||0)+(fj?.total||0) };
    }).filter(Boolean);
    setMesesHist(lista);
  }

  // Expande/colapsa el detalle día-por-día de una semana dentro del historial mensual
  async function toggleDetalleSemana(sid) {
    if (semanaExpandidaId === sid) { setSemanaExpandidaId(null); return; }
    setSemanaExpandidaId(sid);
    if (!detalleSemanasCache[sid] && firebaseOk) {
      try {
        const snap = await getDoc(doc(db, vpComprasSemanaPath(sid)));
        if (snap.exists()) setDetalleSemanasCache(c => ({ ...c, [sid]: snap.data() }));
      } catch(e) {}
    }
  }

  // ── Sumar al Stock ────────────────────────────────────────────────────────────
  async function sumarAlStock(item) {
    if (!firebaseOk || !VP_SECTORES_ALIMENTO.includes(item.sector) || item.cantidad==null) return;
    try {
      const snap = await getDoc(doc(db, vpStockPath()));
      const stockActual = snap.exists() ? snap.data().items||[] : [];
      const key = vpNormalizarNombre(item.texto);
      const idx = stockActual.findIndex(s=>vpNormalizarNombre(s.nombre)===key && s.unidad===item.unidad);
      let nuevoStock;
      if (idx>=0) {
        const ex = stockActual[idx];
        const cantTotal = (ex.cantidad||0)+item.cantidad;
        let precioU = ex.precioUnitario||null;
        if (item.monto!=null && item.cantidad>0) {
          const pN = item.monto/item.cantidad;
          precioU = precioU!=null ? ((precioU*(ex.cantidad||0))+(pN*item.cantidad))/cantTotal : pN;
        }
        nuevoStock=[...stockActual]; nuevoStock[idx]={...ex,cantidad:cantTotal,precioUnitario:precioU,actualizado:Date.now()};
      } else {
        const precioU=(item.monto!=null&&item.cantidad>0)?item.monto/item.cantidad:null;
        nuevoStock=[...stockActual,{id:`${Date.now()}_${Math.random().toString(36).slice(2,6)}`,
          nombre:item.texto,cantidad:item.cantidad,unidad:item.unidad,precioUnitario:precioU,sector:item.sector,actualizado:Date.now()}];
      }
      await setDoc(doc(db,vpStockPath()),{items:nuevoStock});
    } catch(e){}
  }

  // ── CRUD items activos ────────────────────────────────────────────────────────
  function agregar() {
    const texto = nuevo.trim(); if (!texto) return;
    const cantidad = cantidadNueva.trim() ? parseFloat(cantidadNueva.replace(",",".")) : null;
    persistirActivos([...items, {
      id:`${Date.now()}_${Math.random().toString(36).slice(2,6)}`,
      texto, monto:null,
      cantidad:(cantidad&&!isNaN(cantidad))?cantidad:null,
      unidad:unidadNueva, sector:sectorActivo==="todos"?sectorNuevo:sectorActivo, comprado:false, fechaComprado:null,
    }]);
    setNuevo(""); setCantidadNueva("");
  }

  // Tildar un producto: primero pregunta cuánto se pagó (opcional)
  function marcarComprado(it) {
    if (precioDe === it.id) { setPrecioDe(null); return; }
    setPrecioDe(it.id); setPrecioTxt(it.monto ? String(it.monto) : "");
  }
  async function confirmarComprado(it, monto) {
    const ts = Date.now();
    const item = { ...it, monto: monto > 0 ? monto : null, comprado:true, fechaComprado:ts };
    setPrecioDe(null); setPrecioTxt("");
    persistirActivos(items.map(x => x.id === it.id ? item : x));
    await archivarCompra(item, ts);
    if (item.cantidad != null) sumarAlStock(item);
  }

  async function toggleComprado(id) {
    const item = items.find(it=>it.id===id); if (!item) return;
    const marcando = !item.comprado;
    const ts = marcando ? Date.now() : null;
    persistirActivos(items.map(it=>it.id===id?{...it,comprado:marcando,fechaComprado:ts}:it));
    if (marcando) {
      await archivarCompra({...item, fechaComprado:ts}, ts);
      if (item.cantidad!=null) sumarAlStock(item);
    }
  }

  function eliminar(id) { persistirActivos(items.filter(it=>it.id!==id)); }


  // ── Cálculos UI ──────────────────────────────────────────────────────────────
  const totalSemanal = semanaActual?.total || 0;
  const totalComprasMes = mesActual?.total || 0;
  const totalFijosMes = gfEst.resumen.totalPagado;          // solo lo PAGADO de gastos fijos
  const totalMensual = totalComprasMes + totalFijosMes;      // compras + gastos fijos del hogar
  const fmt = n => n.toLocaleString("es-AR",{minimumFractionDigits:0,maximumFractionDigits:2});

  const DIAS_ORDEN = ["Lun","Mar","Mié","Jue","Vie","Sáb","Dom"];
  const rankingMes = [
    ...VP_SECTORES_COMPRA.map(s => ({ ...s, total:compraPorSector[s.id] || 0 })),
    { id:"fijos", label:"Hogar · Gastos fijos", emoji:"🏠", color:GF_COLOR, total:totalFijosMes },
  ].filter(s => s.total > 0).sort((a, b) => b.total - a.total);


  // ── PANTALLA HISTORIAL SEMANAS ────────────────────────────────────────────────
  if (vistaHistorial==="semanas") {
    return (
      <div style={{minHeight:"100vh",background:G.bg,fontFamily:"system-ui,sans-serif",
        padding:"24px 16px 56px",maxWidth:430,margin:"0 auto"}}>
        <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:20}}>
          <button onClick={()=>setVistaHistorial(null)} style={S.btn(false,false)}>← Compras</button>
          <div style={{fontSize:13,fontWeight:600,color:G.text,letterSpacing:1}}>SEMANAS ANTERIORES</div>
        </div>
        {semanasHist.length===0 ? (
          <div style={{textAlign:"center",color:G.textDim,fontSize:12,padding:32}}>
            Sin historial de semanas anteriores todavía.
          </div>
        ) : semanasHist.map(sem => (
          <div key={sem.sid} style={{border:`1px solid ${G.border}`,borderRadius:4,
            padding:"12px",background:G.surf,marginBottom:10}}>
            <div style={{display:"flex",justifyContent:"space-between",marginBottom:8}}>
              <div style={{fontSize:11,color:G.textSec}}>Semana del {sem.sid}</div>
              <div style={{fontSize:16,fontWeight:700,color:G.gold}}>${fmt(sem.total||0)}</div>
            </div>
            {DIAS_ORDEN.filter(d=>sem.dias?.[d]).map(dia => {
              const dData = sem.dias[dia];
              return (
                <div key={dia} style={{padding:"6px 0",borderBottom:`1px solid ${G.border}`}}>
                  <div style={{display:"flex",justifyContent:"space-between",marginBottom:4}}>
                    <span style={{fontSize:11,fontWeight:600,color:G.text}}>{dia}</span>
                    <span style={{fontSize:11,color:G.gold,fontWeight:600}}>${fmt(dData.total||0)}</span>
                  </div>
                  {(dData.items||[]).map((it,i) => (
                    <div key={i} style={{display:"flex",justifyContent:"space-between",
                      fontSize:10,color:G.textDim,padding:"1px 0"}}>
                      <span style={{textTransform:"capitalize"}}>{it.texto}
                        {it.cantidad ? ` · ${it.cantidad}${VP_UNIDADES.find(u=>u.id===it.unidad)?.label}` : ""}
                      </span>
                      {it.monto ? <span style={{color:G.textSec}}>${fmt(it.monto)}</span> : null}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    );
  }

  // ── PANTALLA HISTORIAL MESES ──────────────────────────────────────────────────
  if (vistaHistorial==="meses") {
    const MESES_LABEL = ["","Ene","Feb","Mar","Abr","May","Jun","Jul","Ago","Sep","Oct","Nov","Dic"];
    return (
      <div style={{minHeight:"100vh",background:G.bg,fontFamily:"system-ui,sans-serif",
        padding:"24px 16px 56px",maxWidth:430,margin:"0 auto"}}>
        <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:20}}>
          <button onClick={()=>setVistaHistorial(null)} style={S.btn(false,false)}>← Compras</button>
          <div style={{fontSize:13,fontWeight:600,color:G.text,letterSpacing:1}}>MESES ANTERIORES</div>
        </div>
        {mesesHist.length===0 ? (
          <div style={{textAlign:"center",color:G.textDim,fontSize:12,padding:32}}>
            Sin historial mensual todavía.
          </div>
        ) : mesesHist.map(mes => {
          const [anio,numMes] = mes.mid.split("-");
          const semanas = Object.values(mes.semanas||{}).sort((a,b)=>a.sid>b.sid?1:-1);
          return (
            <div key={mes.mid} style={{border:`1px solid ${G.border}`,borderRadius:4,
              padding:"12px",background:G.surf,marginBottom:10}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
                <div style={{fontSize:13,fontWeight:600,color:G.text}}>
                  {MESES_LABEL[parseInt(numMes)]} {anio}
                </div>
                <div style={{fontSize:18,fontWeight:700,color:G.gold}}>${fmt(mes.total||0)}</div>
              </div>
              {mes.fijosTotal>0 && (
                <div style={{padding:"7px 2px",borderBottom:`1px solid ${G.border}`}}>
                  <div style={{display:"flex",justifyContent:"space-between",fontSize:11}}>
                    <span style={{color:GF_COLOR}}>🏠 Gastos fijos (hogar)</span>
                    <span style={{color:GF_COLOR,fontWeight:600}}>${fmt(mes.fijosTotal)}</span>
                  </div>
                  {(mes.fijosLista||[]).map(f=>(
                    <div key={f.id} style={{display:"flex",justifyContent:"space-between",fontSize:9,
                      color:G.textDim,padding:"2px 0 0 14px"}}>
                      <span>{f.emoji} {f.nombre}</span><span>${fmt(f.monto)}</span>
                    </div>
                  ))}
                </div>
              )}
              {semanas.map(sem => {
                const expandida = semanaExpandidaId === sem.sid;
                const detalle   = detalleSemanasCache[sem.sid];
                return (
                  <div key={sem.sid} style={{borderBottom:`1px solid ${G.border}`}}>
                    <div onClick={()=>toggleDetalleSemana(sem.sid)}
                      style={{display:"flex",justifyContent:"space-between",alignItems:"center",
                        padding:"7px 2px",fontSize:11,cursor:"pointer"}}>
                      <span style={{color:G.textSec,display:"flex",alignItems:"center",gap:5}}>
                        <span style={{fontSize:9,color:G.textDim,display:"inline-block",
                          transition:"transform .15s",transform:expandida?"rotate(90deg)":"rotate(0deg)"}}>▸</span>
                        Semana del {sem.sid}
                      </span>
                      <span style={{color:G.gold,fontWeight:600}}>${fmt(sem.total||0)}</span>
                    </div>
                    {expandida && (
                      <div style={{padding:"2px 0 10px 14px"}}>
                        {!detalle ? (
                          <div style={{fontSize:10,color:G.textDim,padding:"6px 0"}}>Cargando…</div>
                        ) : DIAS_ORDEN.filter(d=>detalle.dias?.[d]).length===0 ? (
                          <div style={{fontSize:10,color:G.textDim,padding:"6px 0"}}>Sin detalle guardado para esta semana.</div>
                        ) : DIAS_ORDEN.filter(d=>detalle.dias?.[d]).map(dia => {
                          const dData = detalle.dias[dia];
                          return (
                            <div key={dia} style={{padding:"5px 0",borderBottom:`1px solid ${G.border}55`}}>
                              <div style={{display:"flex",justifyContent:"space-between",marginBottom:3}}>
                                <span style={{fontSize:10,fontWeight:600,color:G.text}}>{dia}</span>
                                <span style={{fontSize:10,color:G.gold,fontWeight:600}}>${fmt(dData.total||0)}</span>
                              </div>
                              {(dData.items||[]).map((it,i) => (
                                <div key={i} style={{display:"flex",justifyContent:"space-between",
                                  fontSize:9,color:G.textDim,padding:"1px 0"}}>
                                  <span style={{textTransform:"capitalize"}}>{it.texto}
                                    {it.cantidad ? ` · ${it.cantidad}${VP_UNIDADES.find(u=>u.id===it.unidad)?.label}` : ""}
                                  </span>
                                  {it.monto ? <span style={{color:G.textSec}}>${fmt(it.monto)}</span> : null}
                                </div>
                              ))}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
              <div style={{fontSize:9,color:G.textDim,marginTop:6}}>
                {semanas.reduce((a,s)=>a+(s.cantItems||0),0)} compras registradas
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // ── VISTA PRINCIPAL ───────────────────────────────────────────────────────────
  const sectorInfo = id => VP_SECTORES_COMPRA.find(s => s.id === id) || { emoji:"📦", label:id, color:G.textSec };
  const sectoresLista = VP_SECTORES_COMPRA.filter(s => VP_SECTORES_ALIMENTO.includes(s.id));
  const itemsVista = sectorActivo === "todos" ? items : items.filter(it => it.sector === sectorActivo);
  const pendientesVista = itemsVista.filter(it => !it.comprado);
  const compradosVista = itemsVista.filter(it => it.comprado && vpEsHoy(it.fechaComprado));
  const totalCompradosVista = compradosVista.reduce((a, it) => a + (it.monto || 0), 0);
  const hoyNombre = vpDiaNombre();
  const totalHoy = semanaActual?.dias?.[hoyNombre]?.total || 0;
  const gastosVidaMes = finGastosVida(compraPorSector);
  const pctVida = Math.min(100, gastosVidaMes / FIN_GASTOS_VIDA_META * 100);
  const maxDia = Math.max(1, ...DIAS_ORDEN.map(d => semanaActual?.dias?.[d]?.total || 0));
  const ultimos = DIAS_ORDEN.slice().reverse().flatMap(d =>
    (semanaActual?.dias?.[d]?.items || []).map((it, i) => ({ ...it, dia:d, k:`${d}_${i}` })))
    .sort((a, b) => (b.ts || 0) - (a.ts || 0));
  const maxMes = rankingMes.length ? rankingMes[0].total : 1;
  const chip = (activo, color) => ({
    flexShrink:0, whiteSpace:"nowrap", padding:"8px 12px", fontSize:12, cursor:"pointer", borderRadius:20,
    border:`1px solid ${activo ? color : G.border}`, background: activo ? `${color}22` : G.surf2,
    color: activo ? color : G.textSec, fontWeight: activo ? 600 : 400, touchAction:"manipulation",
  });
  const tarjeta = { border:`1px solid ${G.border}`, borderRadius:10, background:G.surf, padding:"14px", marginBottom:12 };
  const titulo = { fontSize:10, color:G.gold, letterSpacing:2, marginBottom:10, fontWeight:600 };

  function filaPendiente(it) {
    const sc = sectorInfo(it.sector);
    const pidiendo = precioDe === it.id;
    return (
      <div key={it.id} style={{ border:`1px solid ${pidiendo ? G.gold : G.border}`, borderRadius:8, marginBottom:6,
        background:G.surf, overflow:"hidden" }}>
        <div style={{ display:"flex", alignItems:"center", gap:12, padding:"12px" }}>
          <button onClick={() => marcarComprado(it)} aria-label={`Comprado ${it.texto}`}
            style={{ width:26, height:26, borderRadius:13, flexShrink:0, cursor:"pointer", background:"transparent",
              border:`2px solid ${pidiendo ? G.gold : G.textSec}`, touchAction:"manipulation" }}/>
          <div style={{ flex:1, minWidth:0 }} onClick={() => marcarComprado(it)}>
            <div style={{ fontSize:15, color:G.text, textTransform:"capitalize" }}>{it.texto}</div>
            <div style={{ fontSize:11, color:G.textSec, marginTop:2 }}>
              {sectorActivo === "todos" && <span style={{ color:sc.color }}>{sc.emoji} {sc.label}</span>}
              {it.cantidad != null && <>{sectorActivo === "todos" ? " · " : ""}{it.cantidad} {VP_UNIDADES.find(u => u.id === it.unidad)?.label}</>}
            </div>
          </div>
          <button onClick={() => eliminar(it.id)} aria-label={`Quitar ${it.texto}`}
            style={{ background:"none", border:"none", color:G.textDim, fontSize:20, cursor:"pointer", padding:"0 4px", lineHeight:1 }}>×</button>
        </div>
        {pidiendo && (
          <div style={{ display:"flex", gap:6, padding:"0 12px 12px", alignItems:"center" }}>
            <span style={{ fontSize:12, color:G.textSec }}>¿Cuánto pagaste?</span>
            <input autoFocus value={precioTxt} onChange={e => setPrecioTxt(e.target.value)} inputMode="decimal" placeholder="$"
              onKeyDown={e => e.key === "Enter" && confirmarComprado(it, gfMonto(precioTxt))}
              style={{ ...S.inp(false), flex:1, fontSize:16, textAlign:"right" }}/>
            <button onClick={() => confirmarComprado(it, gfMonto(precioTxt))}
              style={{ padding:"9px 12px", borderRadius:6, background:G.gold, border:"none", color:G.bg, fontWeight:700, cursor:"pointer" }}>✓</button>
            <button onClick={() => confirmarComprado(it, 0)}
              style={{ padding:"9px 8px", borderRadius:6, background:G.surf2, border:`1px solid ${G.border}`, color:G.textSec, fontSize:11, cursor:"pointer" }}>Sin $</button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div style={{minHeight:"100vh",background:G.bg,fontFamily:"system-ui,sans-serif",
      padding:"20px 16px 110px",maxWidth:430,margin:"0 auto"}}>

      {/* Header */}
      <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:14}}>
        <button onClick={onBack} style={S.btn(false,false)}>← Pilares</button>
        <div style={{flex:1}}/>
        {onAbrirFijos&&<button onClick={onAbrirFijos} data-testid="btn-fijos" style={chip(false, GF_COLOR)}>🏠 Fijos</button>}
        {onAbrirStock&&<button onClick={onAbrirStock} style={chip(false, G.gold)}>📦 Stock</button>}
        {saveStatus!=="idle"&&<span style={{fontSize:10,color:saveStatus==="saved"?"#7AB85A":saveStatus==="error"?"#C9724C":G.gold}}>
          {saveStatus==="saving"?"…":saveStatus==="saved"?"✓":"!"}</span>}
      </div>

      <GfBanner alerta={gfEst.alerta} onClick={onAbrirFijos}/>

      {/* Resumen del mes */}
      <div style={{...tarjeta, background:`linear-gradient(135deg, ${G.surf} 0%, #16130a 100%)`, border:`1px solid ${G.goldMid}`}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
          <div onClick={()=>{cargarHistorialMeses();setVistaHistorial("meses");}} style={{cursor:"pointer"}}>
            <div style={{fontSize:11,color:G.textSec}}>Gastado en {MESES[new Date().getMonth()].toLowerCase()}</div>
            <div data-testid="total-mensual" style={{fontSize:30,fontWeight:800,color:G.gold,lineHeight:1.15}}>${fmt(totalMensual)}</div>
            {totalFijosMes>0&&<div style={{fontSize:11,color:GF_COLOR,marginTop:2}}>incluye ${fmt(totalFijosMes)} de fijos</div>}
          </div>
          <div style={{textAlign:"right"}}>
            <div onClick={()=>{cargarHistorialSemanas();setVistaHistorial("semanas");}} style={{cursor:"pointer",marginBottom:6}}>
              <div style={{fontSize:10,color:G.textSec}}>Semana</div>
              <div style={{fontSize:15,fontWeight:700,color:G.text}}>${fmt(totalSemanal)}</div>
            </div>
            <div style={{fontSize:10,color:G.textSec}}>Hoy</div>
            <div style={{fontSize:15,fontWeight:700,color:G.text}}>${fmt(totalHoy)}</div>
          </div>
        </div>
        <div style={{marginTop:12}}>
          <div style={{display:"flex",justifyContent:"space-between",fontSize:11,color:G.textSec,marginBottom:4}}>
            <span>Gastos de vida</span>
            <span style={{color:gastosVidaMes>FIN_GASTOS_VIDA_META?"#C9724C":G.text}}>${fmt(gastosVidaMes)} / ${fmt(FIN_GASTOS_VIDA_META)}</span>
          </div>
          <div style={{height:6,background:G.surf2,borderRadius:3,overflow:"hidden"}}>
            <div style={{width:`${pctVida}%`,height:"100%",borderRadius:3,
              background:pctVida>=100?"#C9724C":pctVida>=80?G.gold:"#7AB85A"}}/>
          </div>
        </div>
      </div>

      {/* Pestañas */}
      <div style={{display:"flex",background:G.surf2,borderRadius:10,padding:3,marginBottom:14,border:`1px solid ${G.border}`}}>
        {[["lista",`🛒 Lista${items.filter(i=>!i.comprado).length?` · ${items.filter(i=>!i.comprado).length}`:""}`],["gastos","📊 Gastos"]].map(([id,label])=>(
          <button key={id} onClick={()=>setTabCompras(id)}
            style={{flex:1,padding:"10px",borderRadius:8,border:"none",cursor:"pointer",fontSize:13,
              background:tabCompras===id?G.gold:"transparent",color:tabCompras===id?G.bg:G.textSec,fontWeight:tabCompras===id?700:500}}>
            {label}
          </button>
        ))}
      </div>

      {tabCompras === "lista" ? (
        <>
          {/* Filtro por sector */}
          <div style={{display:"flex",gap:6,marginBottom:12,overflowX:"auto",paddingBottom:2}}>
            <button onClick={()=>setSectorActivo("todos")} style={chip(sectorActivo==="todos", G.gold)}>Todos</button>
            {sectoresLista.map(s=>{
              const n = items.filter(it=>it.sector===s.id&&!it.comprado).length;
              return <button key={s.id} onClick={()=>setSectorActivo(s.id)} style={chip(sectorActivo===s.id, s.color)}>
                {s.emoji} {s.label}{n?` ${n}`:""}
              </button>;
            })}
          </div>

          {/* Agregar a la lista */}
          <div style={{...tarjeta,padding:"10px"}}>
            <div style={{display:"flex",gap:6}}>
              <input value={nuevo} onChange={e=>setNuevo(e.target.value)} onKeyDown={e=>e.key==="Enter"&&agregar()}
                placeholder={`Agregar a ${sectorActivo==="todos"?"la lista":sectorInfo(sectorActivo).label}…`}
                style={{...S.inp(false),flex:1,fontSize:16,padding:"10px"}}/>
              <button onClick={agregar} aria-label="Agregar"
                style={{width:46,borderRadius:8,background:G.gold,border:"none",color:G.bg,fontSize:22,cursor:"pointer",fontWeight:700}}>+</button>
            </div>
            {nuevo.trim() && (
              <div style={{display:"flex",gap:6,marginTop:8,alignItems:"center"}}>
                <input value={cantidadNueva} onChange={e=>setCantidadNueva(e.target.value)} onKeyDown={e=>e.key==="Enter"&&agregar()}
                  placeholder="Cant. (opcional)" inputMode="decimal" style={{...S.inp(false),flex:1,textAlign:"center"}}/>
                {VP_UNIDADES.map(u=>(
                  <button key={u.id} onClick={()=>setUnidadNueva(u.id)} style={chip(unidadNueva===u.id, G.gold)}>{u.label}</button>
                ))}
              </div>
            )}
            {nuevo.trim() && sectorActivo==="todos" && (
              <div style={{display:"flex",gap:6,marginTop:8,overflowX:"auto"}}>
                {sectoresLista.map(s=>(
                  <button key={s.id} onClick={()=>setSectorNuevo(s.id)} style={chip(sectorNuevo===s.id, s.color)}>{s.emoji} {s.label}</button>
                ))}
              </div>
            )}
          </div>

          {loading ? (
            <div style={{textAlign:"center",color:G.textSec,fontSize:12,padding:20}}>Cargando…</div>
          ) : pendientesVista.length===0 && compradosVista.length===0 ? (
            <div style={{textAlign:"center",color:G.textSec,fontSize:13,padding:"28px 10px",lineHeight:1.6}}>
              <div style={{fontSize:30,marginBottom:6}}>🧺</div>
              La lista está vacía. Agregá lo que tenés que comprar y tildalo cuando lo compres.
            </div>
          ) : (
            <>
              {pendientesVista.length>0 && (
                <div style={{fontSize:11,color:G.textSec,margin:"4px 0 8px"}}>
                  Por comprar · {pendientesVista.length} · tocá el círculo al comprar
                </div>
              )}
              {pendientesVista.map(filaPendiente)}

              {compradosVista.length>0&&(
                <div style={{...tarjeta,marginTop:12,padding:"10px 12px"}}>
                  <div onClick={()=>setVerComprados(v=>!v)} style={{display:"flex",justifyContent:"space-between",alignItems:"center",cursor:"pointer"}}>
                    <span style={{fontSize:12,color:G.textSec}}>✓ Comprado hoy · {compradosVista.length}</span>
                    <span style={{fontSize:14,fontWeight:700,color:G.gold}}>${fmt(totalCompradosVista)} {verComprados?"▴":"▾"}</span>
                  </div>
                  {verComprados && (
                    <>
                      {compradosVista.map(it=>(
                        <div key={it.id} style={{display:"flex",alignItems:"center",gap:10,padding:"8px 0",borderTop:`1px solid ${G.border}`,marginTop:6}}>
                          <button onClick={()=>toggleComprado(it.id)} aria-label={`Desmarcar ${it.texto}`}
                            style={{width:22,height:22,borderRadius:11,flexShrink:0,cursor:"pointer",background:"#7AB85A",border:"none",
                              color:G.bg,fontSize:12,fontWeight:700}}>✓</button>
                          <span style={{flex:1,fontSize:13,color:G.textSec,textDecoration:"line-through",textTransform:"capitalize"}}>{it.texto}</span>
                          {it.monto?<span style={{fontSize:12,color:G.gold}}>${fmt(it.monto)}</span>:null}
                        </div>
                      ))}
                      <button onClick={()=>persistirActivos(items.filter(it=>!(it.comprado&&compradosVista.includes(it))))}
                        style={{marginTop:8,fontSize:11,color:G.textSec,background:"none",border:"none",cursor:"pointer",textDecoration:"underline"}}>
                        Sacar los comprados de la lista
                      </button>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </>
      ) : (
        <>
          <button onClick={()=>{try{window.dispatchEvent(new CustomEvent("vp-abrir-gasto"));}catch(e){}}}
            style={{width:"100%",padding:"13px",borderRadius:10,marginBottom:12,cursor:"pointer",fontSize:14,fontWeight:700,
              background:G.goldDim,border:`1px dashed ${G.gold}`,color:G.gold}}>
            + Cargar un gasto
          </button>

          {/* Semana en barras */}
          <div style={tarjeta}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline"}}>
              <div style={titulo}>ESTA SEMANA</div>
              <button onClick={()=>{cargarHistorialSemanas();setVistaHistorial("semanas");}}
                style={{fontSize:11,color:G.textSec,background:"none",border:"none",cursor:"pointer",textDecoration:"underline"}}>Semanas anteriores</button>
            </div>
            <div style={{display:"flex",alignItems:"flex-end",gap:6,height:90}}>
              {DIAS_ORDEN.map(d=>{
                const v = semanaActual?.dias?.[d]?.total || 0;
                const esHoy = d===hoyNombre;
                return (
                  <div key={d} style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"flex-end",height:"100%"}}>
                    {v>0&&<div style={{fontSize:8,color:G.textSec,marginBottom:2}}>{v>=1000?`${Math.round(v/1000)}k`:fmt(v)}</div>}
                    <div style={{width:"100%",maxWidth:26,height:Math.max(3,v/maxDia*62),borderRadius:"4px 4px 0 0",
                      background:esHoy?G.gold:v?`${G.gold}66`:G.surf2}}/>
                  </div>
                );
              })}
            </div>
            <div style={{display:"flex",gap:6,marginTop:4}}>
              {DIAS_ORDEN.map(d=><div key={d} style={{flex:1,textAlign:"center",fontSize:10,color:d===hoyNombre?G.gold:G.textSec,fontWeight:d===hoyNombre?700:400}}>{d}</div>)}
            </div>
          </div>

          {/* Últimos gastos */}
          <div style={tarjeta}>
            <div style={titulo}>ÚLTIMOS GASTOS</div>
            {ultimos.length===0 ? (
              <div style={{fontSize:12,color:G.textSec}}>Todavía no cargaste gastos esta semana.</div>
            ) : (verTodosGastos ? ultimos : ultimos.slice(0,8)).map(it=>{
              const sc = sectorInfo(it.sector);
              return (
                <div key={it.k} style={{display:"flex",alignItems:"center",gap:10,padding:"8px 0",borderTop:`1px solid ${G.border}`}}>
                  <div style={{width:32,height:32,borderRadius:16,background:`${sc.color}22`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:15,flexShrink:0}}>{sc.emoji}</div>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{fontSize:13,color:G.text,textTransform:"capitalize",whiteSpace:"nowrap",overflow:"hidden",textOverflow:"ellipsis"}}>{it.texto}</div>
                    <div style={{fontSize:10,color:G.textSec}}>{it.dia===hoyNombre?"Hoy":it.dia}{it.ts?` · ${vpFechaCorta(it.ts)}`:""} · {sc.label}</div>
                  </div>
                  <span style={{fontSize:14,fontWeight:700,color:G.text}}>${fmt(it.monto||0)}</span>
                </div>
              );
            })}
            {ultimos.length>8&&(
              <button onClick={()=>setVerTodosGastos(v=>!v)} style={{marginTop:6,fontSize:11,color:G.textSec,background:"none",border:"none",cursor:"pointer",textDecoration:"underline"}}>
                {verTodosGastos?"Ver menos":`Ver los ${ultimos.length} de la semana`}
              </button>
            )}
          </div>

          {/* Mes por categoría */}
          {rankingMes.length>0 && (
            <div data-testid="ranking-mes" style={tarjeta}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline"}}>
                <div style={titulo}>EL MES POR CATEGORÍA</div>
                <button onClick={()=>{cargarHistorialMeses();setVistaHistorial("meses");}}
                  style={{fontSize:11,color:G.textSec,background:"none",border:"none",cursor:"pointer",textDecoration:"underline"}}>Meses anteriores</button>
              </div>
              {rankingMes.map(s=>(
                <div key={s.id} onClick={()=>s.id==="fijos"&&onAbrirFijos&&onAbrirFijos()} style={{marginBottom:10,cursor:s.id==="fijos"?"pointer":"default"}}>
                  <div style={{display:"flex",justifyContent:"space-between",fontSize:12,marginBottom:4}}>
                    <span style={{color:G.text}}>{s.emoji} {s.label}{s.id==="fijos"?" ›":""}</span>
                    <span style={{color:G.text,fontWeight:700}}>${fmt(s.total)} <span style={{color:G.textSec,fontWeight:400,fontSize:10}}>{totalMensual>0?Math.round(s.total/totalMensual*100):0}%</span></span>
                  </div>
                  <div style={{height:7,background:G.surf2,borderRadius:4,overflow:"hidden"}}>
                    <div style={{width:`${s.total/maxMes*100}%`,height:"100%",background:s.color,borderRadius:4}}/>
                  </div>
                </div>
              ))}
              <div style={{display:"flex",justifyContent:"space-between",fontSize:12,borderTop:`1px solid ${G.border}`,paddingTop:8,marginTop:4}}>
                <span style={{color:G.textSec}}>Total del mes</span>
                <span style={{color:G.gold,fontWeight:700}}>${fmt(totalMensual)}</span>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
// ═══════════════════════════════════════════════════════════════════════════════
// STOCK — visualización de productos disponibles, editable manualmente
// Se alimenta automáticamente desde Compras al marcar items como comprados.
// ═══════════════════════════════════════════════════════════════════════════════
function VpStock({ onBack }) {
  const [items, setItems]     = useState([]); // [{ id, nombre, cantidad, unidad, precioUnitario, sector, actualizado }]
  const [loading, setLoading] = useState(true);
  const [saveStatus, setSaveStatus] = useState("idle");
  const [sectorActivo, setSectorActivo] = useState("todos");
  const [editandoId, setEditandoId] = useState(null);
  const [edCantidad, setEdCantidad] = useState("");
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [nuevaCantidad, setNuevaCantidad] = useState("");
  const [nuevaUnidad, setNuevaUnidad] = useState("kg");
  const [nuevoSector, setNuevoSector] = useState("verduleria");

  useEffect(() => {
    if (!firebaseOk) { setLoading(false); return; }
    getDoc(doc(db, vpStockPath())).then(snap => {
      setItems(snap.exists() ? snap.data().items || [] : []);
      setLoading(false);
    }).catch(()=>setLoading(false));
  }, []);

  async function persistir(nuevaLista) {
    setItems(nuevaLista);
    if (!firebaseOk) return;
    setSaveStatus("saving");
    try {
      await setDoc(doc(db, vpStockPath()), { items: nuevaLista });
      setSaveStatus("saved");
      setTimeout(()=>setSaveStatus("idle"), 1500);
    } catch(e) { setSaveStatus("error"); }
  }

  function guardarEdicion(id) {
    const cant = parseFloat(edCantidad.replace(",","."));
    persistir(items.map(it => it.id===id ? { ...it, cantidad: isNaN(cant)?0:cant, actualizado:Date.now() } : it));
    setEditandoId(null); setEdCantidad("");
  }

  function eliminarItem(id) {
    persistir(items.filter(it=>it.id!==id));
  }

  function agregarManual() {
    const nombre = nuevoNombre.trim();
    if (!nombre) return;
    const cantidad = parseFloat(nuevaCantidad.replace(",","."));
    persistir([...items, {
      id:`${Date.now()}_${Math.random().toString(36).slice(2,6)}`,
      nombre, cantidad: isNaN(cantidad)?0:cantidad, unidad:nuevaUnidad,
      precioUnitario:null, sector:nuevoSector, actualizado:Date.now(),
    }]);
    setNuevoNombre(""); setNuevaCantidad("");
  }

  const sectoresConTodos = [{id:"todos",label:"Todos",emoji:"📦",color:G.gold}, ...VP_SECTORES_COMPRA.filter(s=>VP_SECTORES_ALIMENTO.includes(s.id))];
  const itemsFiltrados = sectorActivo==="todos" ? items : items.filter(it=>it.sector===sectorActivo);
  const fmt = n => (n??0).toLocaleString("es-AR",{minimumFractionDigits:0,maximumFractionDigits:2});

  return (
    <div style={{minHeight:"100vh",background:G.bg,fontFamily:"system-ui,sans-serif",
      padding:"24px 16px 56px",maxWidth:430,margin:"0 auto"}}>

      <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:16}}>
        <button onClick={onBack} style={S.btn(false,false)}>← Volver</button>
        <div style={{flex:1,textAlign:"right"}}>
          <span style={{fontSize:10,padding:"5px 8px",borderRadius:3,letterSpacing:.5,
            background:saveStatus==="saving"?G.goldDim:saveStatus==="saved"?G.okBg:G.surf2,
            color:saveStatus==="saving"?G.gold:saveStatus==="saved"?"#7AB85A":G.textDim,
            border:`1px solid ${G.border}`}}>
            {saveStatus==="saving"?"GUARDANDO…":saveStatus==="saved"?"✓ GUARDADO":"AUTO"}
          </span>
        </div>
      </div>

      <div style={{textAlign:"center",marginBottom:16}}>
        <div style={{fontSize:28,marginBottom:6}}>📦</div>
        <div style={{fontSize:14,fontWeight:700,color:G.text,letterSpacing:1,fontFamily:"'Courier New',monospace"}}>
          STOCK DE ALIMENTOS
        </div>
        <div style={{fontSize:10,color:G.textDim,marginTop:4}}>
          Se actualiza automáticamente desde Compras
        </div>
      </div>

      {/* Tabs sector */}
      <div style={{display:"flex",gap:4,marginBottom:14,overflowX:"auto"}}>
        {sectoresConTodos.map(s => {
          const active = sectorActivo===s.id;
          return (
            <button key={s.id} onClick={()=>setSectorActivo(s.id)}
              style={{flex:1,whiteSpace:"nowrap",padding:"8px 6px",fontSize:11,cursor:"pointer",
                border:`1px solid ${active?s.color:G.border}`,borderRadius:4,
                background:active?`${s.color}18`:G.surf2,
                color:active?s.color:G.textSec,fontWeight:active?600:400}}>
              {s.emoji} {s.label}
            </button>
          );
        })}
      </div>

      {/* Agregar manual */}
      <div style={{border:`1px solid ${G.border}`,borderRadius:4,padding:"12px",background:G.surf,marginBottom:14}}>
        <div style={{fontSize:9,color:G.gold,letterSpacing:2,marginBottom:8}}>AGREGAR / AJUSTAR MANUAL</div>
        <input value={nuevoNombre} onChange={e=>setNuevoNombre(e.target.value)}
          placeholder="Nombre del producto" style={{...S.inp(false),marginBottom:6}}/>
        <div style={{display:"flex",gap:6}}>
          <input value={nuevaCantidad} onChange={e=>setNuevaCantidad(e.target.value)}
            placeholder="Cant." type="text" inputMode="decimal"
            style={{...S.inp(false),flex:1,textAlign:"center"}}/>
          <select value={nuevaUnidad} onChange={e=>setNuevaUnidad(e.target.value)}
            style={{...S.inp(false),flex:1,cursor:"pointer",textAlign:"center"}}>
            {VP_UNIDADES.map(u=><option key={u.id} value={u.id}>{u.label}</option>)}
          </select>
          <select value={nuevoSector} onChange={e=>setNuevoSector(e.target.value)}
            style={{...S.inp(false),flex:1.4,cursor:"pointer",fontSize:11}}>
            {VP_SECTORES_COMPRA.filter(s=>VP_SECTORES_ALIMENTO.includes(s.id)).map(s=>
              <option key={s.id} value={s.id}>{s.emoji} {s.label}</option>)}
          </select>
        </div>
        <button onClick={agregarManual}
          style={{width:"100%",marginTop:6,padding:"8px",borderRadius:3,background:G.gold,
            border:"none",color:G.bg,fontSize:11,fontWeight:700,cursor:"pointer"}}>
          + AGREGAR AL STOCK
        </button>
      </div>

      {loading ? (
        <div style={{textAlign:"center",color:G.textDim,fontSize:11,padding:20,letterSpacing:1,
          fontFamily:"'Courier New',monospace"}}>CARGANDO STOCK...</div>
      ) : itemsFiltrados.length===0 ? (
        <div style={{textAlign:"center",color:G.textDim,fontSize:12,padding:30}}>
          Sin productos en stock. Comprá algo en {sectorActivo==="todos"?"Verdulería, Carnicería o Supermercado":"este sector"} para que aparezca aquí.
        </div>
      ) : (
        itemsFiltrados.sort((a,b)=>a.nombre.localeCompare(b.nombre)).map(it => {
          const sectorInfo = VP_SECTORES_COMPRA.find(s=>s.id===it.sector);
          const bajo = it.cantidad <= 0;
          return (
            <div key={it.id} style={{display:"flex",alignItems:"center",gap:10,padding:"10px 12px",
              border:`1px solid ${bajo?"#C9724C44":G.border}`,borderRadius:4,marginBottom:5,
              background:bajo?"#1a050008":G.surf}}>
              <span style={{fontSize:16}}>{sectorInfo?.emoji||"📦"}</span>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontSize:13,color:G.text,textTransform:"capitalize"}}>{it.nombre}</div>
                {it.precioUnitario!=null && (
                  <div style={{fontSize:10,color:G.textDim,marginTop:1}}>
                    ${fmt(it.precioUnitario)} por {VP_UNIDADES.find(u=>u.id===it.unidad)?.label}
                  </div>
                )}
              </div>
              {editandoId===it.id ? (
                <>
                  <input autoFocus value={edCantidad} onChange={e=>setEdCantidad(e.target.value)}
                    onKeyDown={e=>e.key==="Enter"&&guardarEdicion(it.id)}
                    type="text" inputMode="decimal"
                    style={{width:60,fontSize:13,padding:"4px 6px",textAlign:"center",
                      border:`1px solid ${G.gold}`,borderRadius:3,background:G.surf2,
                      color:G.gold,outline:"none",fontFamily:"inherit"}}/>
                  <button onClick={()=>guardarEdicion(it.id)}
                    style={{background:"none",border:"none",color:G.gold,fontSize:14,cursor:"pointer"}}>✓</button>
                </>
              ) : (
                <div onClick={()=>{setEditandoId(it.id);setEdCantidad(String(it.cantidad));}}
                  style={{textAlign:"right",cursor:"pointer"}}>
                  <div style={{fontSize:15,fontWeight:700,color:bajo?"#C9724C":G.gold}}>
                    {fmt(it.cantidad)}
                  </div>
                  <div style={{fontSize:9,color:G.textDim}}>{VP_UNIDADES.find(u=>u.id===it.unidad)?.label}</div>
                </div>
              )}
              <button onClick={()=>eliminarItem(it.id)}
                style={{background:"none",border:"none",color:G.textDim,fontSize:16,
                  cursor:"pointer",padding:"0 4px",lineHeight:1}}>×</button>
            </div>
          );
        })
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TEORÍA — Crudo vs. cocido y método para calcular macros de una receta
// ═══════════════════════════════════════════════════════════════════════════════
const VP_FACTORES_COCCION = [
  { alimento:"Pechuga de pollo",        nota:"pierde ~25-28%", ejemplo:"100g crudo → ~73g cocido" },
  { alimento:"Carne vacuna (magra)",    nota:"pierde ~25-30%", ejemplo:"100g crudo → ~72g cocido" },
  { alimento:"Arroz blanco",            nota:"gana ~x2,5-3",   ejemplo:"100g crudo → ~260g cocido" },
  { alimento:"Pastas",                  nota:"gana ~x2,2-2,5", ejemplo:"100g crudo → ~230g cocido" },
  { alimento:"Papa / batata hervida",   nota:"pierde poco, ~x0,9", ejemplo:"100g crudo → ~90g cocido" },
  { alimento:"Legumbres secas",         nota:"gana ~x2,5-3",   ejemplo:"100g crudo → ~270g cocido" },
];

function VpTeoriaMacros() {
  const [abierto, setAbierto] = useState(false);
  return (
    <div style={{border:`1px solid ${G.border}`,borderRadius:4,padding:"12px",background:G.surf,marginBottom:14}}>
      <div onClick={()=>setAbierto(a=>!a)}
        style={{display:"flex",justifyContent:"space-between",alignItems:"center",cursor:"pointer",
          touchAction:"manipulation",WebkitTapHighlightColor:"transparent"}}>
        <div style={{fontSize:9,color:G.gold,letterSpacing:2,fontFamily:"system-ui,sans-serif"}}>
          📚 TEORÍA: CRUDO VS. COCIDO Y CÁLCULO DE MACROS
        </div>
        <div style={{fontSize:11,color:G.textDim}}>{abierto ? "▲" : "▼"}</div>
      </div>
      {abierto && (
        <div style={{marginTop:10,fontFamily:"system-ui,sans-serif"}}>
          <div style={{fontSize:11,color:G.textSec,lineHeight:1.6,marginBottom:10}}>
            Las tablas nutricionales están armadas sobre <strong style={{color:G.text}}>peso crudo</strong>.
            Al cocinar, el agua se va (o se absorbe) y el peso cambia, pero los nutrientes totales no.
            <strong style={{color:G.gold}}> Por eso siempre hay que pesar y cargar los ingredientes en crudo,
            antes de cocinar</strong> — nunca busques el valor de algo ya cocido en una tabla de crudo.
          </div>
          <div style={{overflowX:"auto",marginBottom:10}}>
            <table style={{width:"100%",borderCollapse:"collapse",fontSize:11}}>
              <thead>
                <tr style={{borderBottom:`1px solid ${G.border}`}}>
                  <th style={{textAlign:"left",padding:"4px 6px",color:G.textDim,fontWeight:600}}>Alimento</th>
                  <th style={{textAlign:"left",padding:"4px 6px",color:G.textDim,fontWeight:600}}>Factor</th>
                  <th style={{textAlign:"left",padding:"4px 6px",color:G.textDim,fontWeight:600}}>Ejemplo</th>
                </tr>
              </thead>
              <tbody>
                {VP_FACTORES_COCCION.map((f,i)=>(
                  <tr key={i} style={{borderBottom:`1px solid ${G.border}55`}}>
                    <td style={{padding:"5px 6px",color:G.text}}>{f.alimento}</td>
                    <td style={{padding:"5px 6px",color:G.gold,whiteSpace:"nowrap"}}>{f.nota}</td>
                    <td style={{padding:"5px 6px",color:G.textSec,whiteSpace:"nowrap",fontSize:10}}>{f.ejemplo}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{fontSize:11,color:G.textSec,lineHeight:1.6,marginBottom:10}}>
            <strong style={{color:G.text}}>Método para dividir en tuppers:</strong> cociná todos los
            ingredientes de la receta juntos, pesá el total ya cocido y dividilo por peso en partes
            iguales (ej: 2 tuppers = mitad y mitad). Si la mezcla es homogénea, cada tupper tiene
            exactamente la mitad de los macros totales de la receta — no hace falta recalcular sobre
            el peso cocido.
          </div>
          <div style={{fontSize:11,color:G.textSec,lineHeight:1.6,marginBottom:10}}>
            <strong style={{color:G.text}}>Objetivos diarios de referencia:</strong> proteína entre
            1,8-2,2 g por kg de peso corporal protege masa muscular en déficit; un déficit moderado de
            300-500 kcal por debajo de tu mantenimiento baja grasa sin frenar el rendimiento. El
            mantenimiento se puede estimar con Mifflin-St Jeor: <span style={{color:G.gold}}>
            10×peso(kg) + 6,25×altura(cm) − 5×edad + 5</span>, multiplicado por un factor de actividad
            (~1,55-1,75 si entrenás fuerte la mayoría de los días).
          </div>
          <div style={{fontSize:11,color:G.gold,fontWeight:600,lineHeight:1.5}}>
            👉 Usá esto junto con el "🎯 Objetivo de macros" de cada receta abajo: cargá tu objetivo,
            metés los ingredientes, y el botón 🎯 en cada uno te calcula cuánto necesitás de ESE
            ingrediente para cubrir lo que falta — así podés cambiar arroz por papa, por ejemplo,
            y la cantidad se recalcula sola.
          </div>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// CALCULADORA DE OBJETIVO FIJO — objetivo por tupper fijo (déficit ya contemplado,
// calculado en base a 86,5kg / 1.80m / 25 años / entrenamiento fuerte), el variable
// es la cantidad de tuppers: cargás ingredientes crudos totales, elegís en cuántos
// tuppers se reparte, y te dice si cubre el objetivo o cuánto falta agregar de cada uno.
// ═══════════════════════════════════════════════════════════════════════════════
// Objetivo por tupper por defecto = mitad del objetivo diario del Plan 100 días
// (2450 kcal / 185 g prot / 235 g carb / 80 g grasas): desayuno 20% + 2 tuppers de 40%.
const VP_OBJETIVO_TUPPER_FIJO_DEFAULT = { kcal:1225, carbs:118, prot:93, grasas:40 };

function vpCalculadoraObjetivoPath() {
  return "vida_personal/_nutricion/calculadora_objetivo/actual";
}

// ═══════════════════════════════════════════════════════════════════════════════
// RECETAS — base de platos: ingredientes + cantidades + info nutricional
// Carga manual o automática (sube PDF/imagen y la IA extrae los datos)
// ═══════════════════════════════════════════════════════════════════════════════
function VpRecetaForm({ recetaInicial, onGuardar, onCancelar }) {
  const [nombre, setNombre] = useState(recetaInicial?.nombre || "");
  const [porcionesBase, setPorcionesBase] = useState(recetaInicial?.porcionesBase || "4");
  const [ingredientes, setIngredientes] = useState(recetaInicial?.ingredientes || [{nombre:"",cantidad:"",unidad:"kg"}]);
  const [kcal, setKcal] = useState(recetaInicial?.nutricion?.kcal || "");
  const [carbs, setCarbs] = useState(recetaInicial?.nutricion?.carbs || "");
  const [prot, setProt] = useState(recetaInicial?.nutricion?.prot || "");
  const [grasas, setGrasas] = useState(recetaInicial?.nutricion?.grasas || "");
  const [objKcal, setObjKcal]     = useState(recetaInicial?.objetivo?.kcal   || "");
  const [objCarbs, setObjCarbs]   = useState(recetaInicial?.objetivo?.carbs  || "");
  const [objProt, setObjProt]     = useState(recetaInicial?.objetivo?.prot  || "");
  const [objGrasas, setObjGrasas] = useState(recetaInicial?.objetivo?.grasas|| "");
  const [archivo, setArchivo] = useState(null);
  const [procesando, setProcesando] = useState(false);
  const [errorIA, setErrorIA] = useState("");
  const [nutricionManual, setNutricionManual] = useState(!!recetaInicial); // si ya tenía datos, no auto-sobreescribir
  const [tablaLista, setTablaLista] = useState(!!vpTablaNutricionalCache);
  const fileInputRef = useRef(null);

  // Precarga la tabla nutricional (desde Firebase o la semilla) antes de poder calcular
  useEffect(() => {
    if (vpTablaNutricionalCache) { setTablaLista(true); return; }
    vpCargarTablaNutricional().then(() => setTablaLista(true));
  }, []);

  // Auto-cálculo: cada vez que cambian los ingredientes (o termina de cargar la tabla),
  // recalculamos la nutrición total sumando lo que reconocemos en la tabla nutricional.
  // No pisa valores si el usuario ya tocó los campos manualmente (nutricionManual=true).
  const nutricionCalculada = !tablaLista ? { kcal:0,carbs:0,prot:0,grasas:0,reconocidos:0 } : ingredientes.reduce((acc, ing) => {
    if (!ing.nombre.trim() || !ing.cantidad) return acc;
    const cant = parseFloat(String(ing.cantidad).replace(",","."));
    if (isNaN(cant)) return acc;
    const calc = vpCalcularNutricionIngrediente(ing.nombre, cant, ing.unidad);
    if (!calc) return acc;
    return {
      kcal: acc.kcal + calc.kcal, carbs: acc.carbs + calc.carbs,
      prot: acc.prot + calc.prot, grasas: acc.grasas + calc.grasas,
      reconocidos: acc.reconocidos + 1,
    };
  }, { kcal:0, carbs:0, prot:0, grasas:0, reconocidos:0 });

  const ingredientesConNombre = ingredientes.filter(i=>i.nombre.trim()).length;
  const todosReconocidos = ingredientesConNombre > 0 && nutricionCalculada.reconocidos === ingredientesConNombre;

  useEffect(() => {
    if (nutricionManual) return; // el usuario ya editó a mano, no lo pisamos
    if (nutricionCalculada.reconocidos === 0) return;
    setKcal(String(Math.round(nutricionCalculada.kcal)));
    setCarbs(String(Math.round(nutricionCalculada.carbs)));
    setProt(String(Math.round(nutricionCalculada.prot)));
    setGrasas(String(Math.round(nutricionCalculada.grasas)));
  }, [JSON.stringify(ingredientes), tablaLista]);

  function agregarIngrediente() {
    setIngredientes([...ingredientes, {nombre:"",cantidad:"",unidad:"kg"}]);
  }
  function actualizarIngrediente(i, campo, valor) {
    setIngredientes(ingredientes.map((ing,idx)=>idx===i?{...ing,[campo]:valor}:ing));
  }
  function eliminarIngrediente(i) {
    setIngredientes(ingredientes.filter((_,idx)=>idx!==i));
  }

  // Objetivo actual como objeto — 0 si el campo está vacío
  const objetivoActual = {
    kcal: parseFloat(objKcal)||0, carbs: parseFloat(objCarbs)||0,
    prot: parseFloat(objProt)||0, grasas: parseFloat(objGrasas)||0,
  };
  const hayObjetivo = objetivoActual.kcal>0 || objetivoActual.carbs>0 || objetivoActual.prot>0 || objetivoActual.grasas>0;

  // Ajusta la cantidad del ingrediente i para cubrir lo que falta del objetivo,
  // sumando lo que ya aportan TODOS LOS DEMÁS ingredientes de la receta.
  function sugerirCantidad(i) {
    const ing = ingredientes[i];
    if (!ing.nombre.trim()) return;
    const sumaOtros = ingredientes.reduce((acc, o, idx) => {
      if (idx===i || !o.nombre.trim() || !o.cantidad) return acc;
      const cant = parseFloat(String(o.cantidad).replace(",","."));
      if (isNaN(cant)) return acc;
      const calc = vpCalcularNutricionIngrediente(o.nombre, cant, o.unidad);
      if (!calc) return acc;
      return { kcal:acc.kcal+calc.kcal, carbs:acc.carbs+calc.carbs, prot:acc.prot+calc.prot, grasas:acc.grasas+calc.grasas };
    }, { kcal:0, carbs:0, prot:0, grasas:0 });

    const restante = {
      kcal:   objetivoActual.kcal   - sumaOtros.kcal,
      carbs:  objetivoActual.carbs  - sumaOtros.carbs,
      prot:   objetivoActual.prot   - sumaOtros.prot,
      grasas: objetivoActual.grasas - sumaOtros.grasas,
    };
    const sugerido = vpCantidadSugeridaParaObjetivo(ing.nombre, ing.unidad, restante);
    if (!sugerido) return;
    actualizarIngrediente(i, "cantidad", sugerido.cantidad.toFixed(2));
  }

  // Convierte el archivo a base64 y pide a la IA que extraiga la receta estructurada
  async function procesarConIA(file) {
    setProcesando(true); setErrorIA("");
    try {
      const base64 = await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(r.result.split(",")[1]);
        r.onerror = () => rej(new Error("No se pudo leer el archivo"));
        r.readAsDataURL(file);
      });
      const esPdf = file.type === "application/pdf";
      const mediaType = file.type || (esPdf ? "application/pdf" : "image/jpeg");

      const contentBlock = esPdf
        ? { type:"document", source:{ type:"base64", media_type:mediaType, data:base64 } }
        : { type:"image", source:{ type:"base64", media_type:mediaType, data:base64 } };

      const response = await fetch("/api/wearbody-import", {
        method:"POST",
        headers:await vpIaHeaders(),
        body: JSON.stringify({
          model:"claude-sonnet-4-6",
          max_tokens:1500,
          messages:[{
            role:"user",
            content:[
              contentBlock,
              { type:"text", text:
                "Extraé de esta receta: nombre del plato, porciones base que rinde la receta tal como está escrita, " +
                "lista de ingredientes con cantidad numérica y unidad (kg, u o lts), e información nutricional total " +
                "de toda la receta (kcal, carbohidratos en g, proteína en g, grasas en g) si está disponible o se puede estimar. " +
                "Respondé ÚNICAMENTE con un JSON válido, sin texto adicional, sin markdown, con esta forma exacta: " +
                '{"nombre":"...","porcionesBase":4,"ingredientes":[{"nombre":"...","cantidad":0,"unidad":"kg"}],' +
                '"nutricion":{"kcal":0,"carbs":0,"prot":0,"grasas":0}}'
              }
            ]
          }]
        })
      });

      if (!response.ok) {
        let detalle = `HTTP ${response.status}`;
        try { const errBody = await response.json(); detalle = errBody?.error?.message || detalle; } catch(_){}
        throw new Error(`La API respondió con error: ${detalle}`);
      }

      const data = await response.json();
      if (data?.error) throw new Error(data.error.message || "La API devolvió un error");

      const textBlock = (data.content||[]).find(c=>c.type==="text");
      if (!textBlock || !textBlock.text) throw new Error("La respuesta no contenía texto interpretable");

      let textoLimpio = textBlock.text.replace(/```json|```/g,"").trim();
      const inicio = textoLimpio.indexOf("{");
      const fin = textoLimpio.lastIndexOf("}");
      if (inicio === -1 || fin === -1 || fin <= inicio) {
        throw new Error("La IA no devolvió un JSON reconocible");
      }
      textoLimpio = textoLimpio.slice(inicio, fin+1);

      let parsed;
      try {
        parsed = JSON.parse(textoLimpio);
      } catch(parseErr) {
        throw new Error("El JSON devuelto no es válido: " + parseErr.message);
      }

      setNombre(parsed.nombre || "");
      setPorcionesBase(String(parsed.porcionesBase || 4));
      setIngredientes((parsed.ingredientes||[]).map(i=>({
        nombre:i.nombre||"", cantidad:String(i.cantidad??""), unidad:i.unidad||"kg"
      })));
      setKcal(String(parsed.nutricion?.kcal??""));
      setCarbs(String(parsed.nutricion?.carbs??""));
      setProt(String(parsed.nutricion?.prot??""));
      setGrasas(String(parsed.nutricion?.grasas??""));
      setNutricionManual(true);
    } catch(e) {
      setErrorIA(vpMensajeErrorIA(e));
    } finally {
      setProcesando(false);
    }
  }

  function handleArchivo(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setArchivo(file);
    procesarConIA(file);
  }

  function guardar() {
    if (!nombre.trim()) return;
    const ingredientesLimpios = ingredientes
      .filter(i=>i.nombre.trim())
      .map(i=>({ nombre:i.nombre.trim(), cantidad:parseFloat(i.cantidad)||0, unidad:i.unidad }));
    onGuardar({
      id: recetaInicial?.id || `${Date.now()}_${Math.random().toString(36).slice(2,6)}`,
      nombre: nombre.trim(),
      porcionesBase: parseInt(porcionesBase)||4,
      ingredientes: ingredientesLimpios,
      nutricion: {
        kcal: parseFloat(kcal)||0, carbs: parseFloat(carbs)||0,
        prot: parseFloat(prot)||0, grasas: parseFloat(grasas)||0,
      },
      objetivo: {
        kcal: parseFloat(objKcal)||0, carbs: parseFloat(objCarbs)||0,
        prot: parseFloat(objProt)||0, grasas: parseFloat(objGrasas)||0,
      },
      creado: recetaInicial?.creado || Date.now(),
    });
  }

  return (
    <div style={{border:`1px solid ${G.gold}`,borderRadius:4,padding:"14px",background:G.surf,marginBottom:14}}>
      <div style={{fontSize:9,color:G.gold,letterSpacing:2,marginBottom:10}}>
        {recetaInicial ? "EDITAR RECETA" : "NUEVA RECETA"}
      </div>

      {/* Carga por archivo */}
      <div style={{border:`1px dashed ${G.border}`,borderRadius:4,padding:"12px",marginBottom:12,textAlign:"center"}}>
        <input ref={fileInputRef} type="file" accept="image/*,application/pdf" onChange={handleArchivo} style={{display:"none"}}/>
        <button onClick={()=>fileInputRef.current?.click()} disabled={procesando}
          style={{padding:"8px 16px",borderRadius:3,background:procesando?G.surf2:G.goldDim,
            border:`1px solid ${G.goldMid}`,color:G.gold,fontSize:11,fontWeight:600,
            cursor:procesando?"default":"pointer"}}>
          {procesando ? "ANALIZANDO ARCHIVO…" : "📷 SUBIR FOTO O PDF DE LA RECETA"}
        </button>
        {archivo && !procesando && <div style={{fontSize:10,color:G.textDim,marginTop:6}}>{archivo.name}</div>}
        {errorIA && <div style={{fontSize:10,color:"#C9724C",marginTop:6}}>{errorIA}</div>}
        <div style={{fontSize:9,color:G.textDim,marginTop:6}}>o completá los datos manualmente abajo ↓</div>
      </div>

      <div style={{fontSize:9,color:G.textDim,marginBottom:3}}>NOMBRE DEL PLATO</div>
      <input value={nombre} onChange={e=>setNombre(e.target.value)} placeholder="Ej: Pollo al horno con papas"
        style={{...S.inp(false),marginBottom:8}}/>

      <div style={{fontSize:9,color:G.textDim,marginBottom:3}}>PORCIONES QUE RINDE LA RECETA</div>
      <input value={porcionesBase} onChange={e=>setPorcionesBase(e.target.value)} type="number"
        style={{...S.inp(false),marginBottom:10,width:80}}/>

      <div style={{fontSize:9,color:G.gold,letterSpacing:2,marginBottom:6}}>
        🎯 OBJETIVO DE MACROS (opcional — para esta receta/porción)
      </div>
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:4,marginBottom:6}}>
        {[["Kcal",objKcal,setObjKcal],["Carb(g)",objCarbs,setObjCarbs],
          ["Prot(g)",objProt,setObjProt],["Gras(g)",objGrasas,setObjGrasas]].map(([lbl,val,setter])=>(
          <div key={lbl}>
            <div style={{fontSize:8,color:G.textDim,marginBottom:2}}>{lbl}</div>
            <input value={val} onChange={e=>setter(e.target.value)} type="text" inputMode="decimal"
              placeholder="0" style={{...S.inp(false),textAlign:"center",fontSize:12}}/>
          </div>
        ))}
      </div>
      {hayObjetivo && (
        <div style={{fontSize:9,color:G.textDim,marginBottom:10,lineHeight:1.4,fontFamily:"system-ui,sans-serif"}}>
          Cargá el objetivo, agregá tus ingredientes y usá el botón 🎯 en cada uno para que
          la app calcule la cantidad que le falta para cubrirlo (según su macro dominante).
        </div>
      )}

      <div style={{fontSize:9,color:G.gold,letterSpacing:2,marginBottom:6,marginTop:hayObjetivo?0:10}}>INGREDIENTES</div>
      {ingredientes.map((ing,i)=>(
        <div key={i} style={{display:"flex",gap:4,marginBottom:5}}>
          <VpSelectorIngrediente value={ing.nombre} onChange={v=>actualizarIngrediente(i,"nombre",v)} />
          <input value={ing.cantidad} onChange={e=>actualizarIngrediente(i,"cantidad",e.target.value)}
            placeholder="Cant." type="text" inputMode="decimal" style={{...S.inp(false),flex:1,textAlign:"center"}}/>
          <select value={ing.unidad} onChange={e=>actualizarIngrediente(i,"unidad",e.target.value)}
            style={{...S.inp(false),flex:1,cursor:"pointer"}}>
            {VP_UNIDADES.map(u=><option key={u.id} value={u.id}>{u.label}</option>)}
          </select>
          {hayObjetivo && (
            <button onClick={()=>sugerirCantidad(i)} title="Ajustar cantidad para cubrir el objetivo"
              style={{background:G.goldDim,border:`1px solid ${G.goldMid}`,color:G.gold,fontSize:12,
                borderRadius:3,cursor:"pointer",padding:"0 8px",flexShrink:0}}>
              🎯
            </button>
          )}
          <button onClick={()=>eliminarIngrediente(i)}
            style={{background:"none",border:"none",color:G.textDim,fontSize:16,cursor:"pointer",padding:"0 4px"}}>×</button>
        </div>
      ))}
      <button onClick={agregarIngrediente}
        style={{fontSize:10,color:G.textSec,background:"none",border:`1px dashed ${G.border}`,
          borderRadius:3,padding:"6px 10px",cursor:"pointer",marginBottom:12}}>
        + Agregar ingrediente
      </button>

      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}>
        <div style={{fontSize:9,color:G.gold,letterSpacing:2}}>INFO NUTRICIONAL (TOTAL DE LA RECETA)</div>
        {nutricionManual && nutricionCalculada.reconocidos>0 && (
          <button onClick={()=>setNutricionManual(false)}
            style={{fontSize:9,color:G.textDim,background:"none",border:"none",
              cursor:"pointer",textDecoration:"underline"}}>
            recalcular automático
          </button>
        )}
      </div>
      {ingredientesConNombre > 0 && (
        <div style={{fontSize:10,marginBottom:8,padding:"6px 10px",borderRadius:3,
          background: todosReconocidos ? G.okBg : nutricionCalculada.reconocidos>0 ? G.goldDim : "#1a050008",
          color: todosReconocidos ? "#7AB85A" : nutricionCalculada.reconocidos>0 ? G.gold : "#C9724C",
          border:`1px solid ${todosReconocidos?"#5C8A4A55":nutricionCalculada.reconocidos>0?G.goldMid:"#C9724C44"}`}}>
          {todosReconocidos
            ? `✓ ${nutricionCalculada.reconocidos}/${ingredientesConNombre} ingredientes calculados automáticamente`
            : nutricionCalculada.reconocidos>0
              ? `${nutricionCalculada.reconocidos}/${ingredientesConNombre} ingredientes reconocidos · revisá los demás manualmente`
              : `Ningún ingrediente coincide con la base nutricional · cargá los valores manualmente`
          }
        </div>
      )}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6,marginBottom:12}}>
        {[["Kcal",kcal,setKcal],["Carbohidratos (g)",carbs,setCarbs],
          ["Proteína (g)",prot,setProt],["Grasas (g)",grasas,setGrasas]].map(([lbl,val,setter])=>(
          <div key={lbl}>
            <div style={{fontSize:9,color:G.textDim,marginBottom:3}}>{lbl.toUpperCase()}</div>
            <input value={val} onChange={e=>{setter(e.target.value);setNutricionManual(true);}}
              type="text" inputMode="decimal"
              style={{...S.inp(false),textAlign:"center"}}/>
          </div>
        ))}
      </div>

      {hayObjetivo && (
        <div style={{border:`1px solid ${G.gold}44`,borderRadius:4,padding:"10px",marginBottom:12,background:G.surf2}}>
          <div style={{fontSize:9,color:G.gold,letterSpacing:1,marginBottom:8,fontFamily:"system-ui,sans-serif"}}>
            OBJETIVO VS. CALCULADO
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:4}}>
            {[["Kcal",objetivoActual.kcal,nutricionCalculada.kcal],
              ["Carb",objetivoActual.carbs,nutricionCalculada.carbs],
              ["Prot",objetivoActual.prot,nutricionCalculada.prot],
              ["Gras",objetivoActual.grasas,nutricionCalculada.grasas]].map(([lbl,obj,calc])=>{
              const delta = calc - obj;
              const cerca = obj>0 && Math.abs(delta)/obj <= 0.05;
              const color = obj===0 ? G.textDim : cerca ? "#7AB85A" : delta<0 ? "#C9724C" : "#C9A84C";
              return (
                <div key={lbl} style={{textAlign:"center"}}>
                  <div style={{fontSize:8,color:G.textDim}}>{lbl}</div>
                  <div style={{fontSize:13,fontWeight:700,color}}>{Math.round(calc)}</div>
                  <div style={{fontSize:8,color:G.textDim}}>obj. {Math.round(obj)}</div>
                  {obj>0 && (
                    <div style={{fontSize:9,fontWeight:600,color}}>
                      {delta>0?"+":""}{Math.round(delta)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div style={{display:"flex",gap:6}}>
        <button onClick={guardar}
          style={{flex:1,padding:"10px",borderRadius:3,background:G.gold,border:"none",
            color:G.bg,fontSize:12,fontWeight:700,cursor:"pointer"}}>GUARDAR RECETA</button>
        <button onClick={onCancelar}
          style={{flex:1,padding:"10px",borderRadius:3,background:G.surf2,
            border:`1px solid ${G.border}`,color:G.textSec,fontSize:12,cursor:"pointer"}}>CANCELAR</button>
      </div>
    </div>
  );
}

function VpRecetasScreen({ onBack, onUsarReceta }) {
  const [recetas, setRecetas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [mostrarForm, setMostrarForm] = useState(false);
  const [editando, setEditando] = useState(null);

  useEffect(() => {
    if (!firebaseOk) { setLoading(false); return; }
    getDoc(doc(db, vpRecetasPath())).then(snap => {
      setRecetas(snap.exists() ? snap.data().items || [] : []);
      setLoading(false);
    }).catch(()=>setLoading(false));
  }, []);

  async function persistir(nuevaLista) {
    setRecetas(nuevaLista);
    if (!firebaseOk) return;
    try { await setDoc(doc(db, vpRecetasPath()), { items: nuevaLista }); } catch(e) {}
  }

  function guardarReceta(receta) {
    const existe = recetas.some(r=>r.id===receta.id);
    persistir(existe ? recetas.map(r=>r.id===receta.id?receta:r) : [...recetas, receta]);
    setMostrarForm(false); setEditando(null);
  }

  function eliminarReceta(id) {
    persistir(recetas.filter(r=>r.id!==id));
  }

  return (
    <div style={{minHeight:"100vh",background:G.bg,fontFamily:"system-ui,sans-serif",
      padding:"24px 16px 56px",maxWidth:430,margin:"0 auto"}}>

      <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:16}}>
        <button onClick={onBack} style={S.btn(false,false)}>← Cocina</button>
      </div>

      <div style={{textAlign:"center",marginBottom:16}}>
        <div style={{fontSize:28,marginBottom:6}}>📖</div>
        <div style={{fontSize:14,fontWeight:700,color:G.text,letterSpacing:1,fontFamily:"'Courier New',monospace"}}>
          RECETAS
        </div>
      </div>

      <VpTeoriaMacros />

      {mostrarForm ? (
        <VpRecetaForm recetaInicial={editando}
          onGuardar={guardarReceta}
          onCancelar={()=>{setMostrarForm(false);setEditando(null);}}/>
      ) : (
        <button onClick={()=>setMostrarForm(true)}
          style={{width:"100%",padding:"12px",marginBottom:14,borderRadius:3,
            border:`1px dashed ${G.border}`,background:"transparent",
            color:G.textSec,fontSize:12,cursor:"pointer"}}>
          + Agregar nueva receta
        </button>
      )}

      {loading ? (
        <div style={{textAlign:"center",color:G.textDim,fontSize:11,padding:20,letterSpacing:1,
          fontFamily:"'Courier New',monospace"}}>CARGANDO RECETAS...</div>
      ) : recetas.length===0 ? (
        <div style={{textAlign:"center",color:G.textDim,fontSize:12,padding:30}}>
          Sin recetas todavía. Subí una foto o cargala manual.
        </div>
      ) : (
        recetas.map(r => (
          <div key={r.id} style={{border:`1px solid ${G.border}`,borderRadius:4,padding:"12px",
            background:G.surf,marginBottom:8}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:6}}>
              <div style={{fontSize:13,fontWeight:600,color:G.text}}>{r.nombre}</div>
              <div style={{display:"flex",gap:4}}>
                <button onClick={()=>{setEditando(r);setMostrarForm(true);}}
                  style={{background:"none",border:"none",color:G.textDim,fontSize:13,cursor:"pointer"}}>✎</button>
                <button onClick={()=>eliminarReceta(r.id)}
                  style={{background:"none",border:"none",color:G.textDim,fontSize:15,cursor:"pointer"}}>×</button>
              </div>
            </div>
            <div style={{fontSize:10,color:G.textDim,marginBottom:8}}>
              Rinde {r.porcionesBase} porciones · {r.ingredientes.length} ingredientes
            </div>
            <div style={{display:"flex",gap:10,fontSize:10,color:G.textSec,marginBottom:10}}>
              <span>{r.nutricion.kcal} kcal</span>
              <span>{r.nutricion.prot}g prot</span>
              <span>{r.nutricion.carbs}g carb</span>
              <span>{r.nutricion.grasas}g grasa</span>
            </div>
            {onUsarReceta && (
              <button onClick={()=>onUsarReceta(r)}
                style={{width:"100%",padding:"8px",borderRadius:3,background:G.goldDim,
                  border:`1px solid ${G.goldMid}`,color:G.gold,fontSize:11,fontWeight:600,cursor:"pointer"}}>
                🍳 COCINAR ESTA RECETA
              </button>
            )}
          </div>
        ))
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// COCINA — calculador de porciones, info nutricional escalada, verificación de Stock
// ═══════════════════════════════════════════════════════════════════════════════
function VpCocina({ onBack, onVerRecetas, recetaSeleccionada, onLimpiarSeleccion }) {
  const [receta, setReceta] = useState(recetaSeleccionada || null);
  const [porcionesDeseadas, setPorcionesDeseadas] = useState(String(recetaSeleccionada?.porcionesBase || 4));
  const [cantTuppers, setCantTuppers] = useState(String(recetaSeleccionada?.porcionesBase || 4));
  const [vinculado, setVinculado] = useState(true); // modo simple: 1 porción = 1 tupper (el uso más común)
  const [stock, setStock] = useState([]);
  const [loading, setLoading] = useState(true);
  const [descontado, setDescontado] = useState(false);

  useEffect(() => {
    if (!firebaseOk) { setLoading(false); return; }
    getDoc(doc(db, vpStockPath())).then(snap => {
      setStock(snap.exists() ? snap.data().items || [] : []);
      setLoading(false);
    }).catch(()=>setLoading(false));
  }, []);

  useEffect(() => {
    if (recetaSeleccionada) {
      setReceta(recetaSeleccionada);
      setPorcionesDeseadas(String(recetaSeleccionada.porcionesBase || 4));
      setCantTuppers(String(recetaSeleccionada.porcionesBase || 4));
      setDescontado(false);
    }
  }, [recetaSeleccionada]);

  if (!receta) {
    return (
      <div style={{minHeight:"100vh",background:G.bg,fontFamily:"system-ui,sans-serif",
        padding:"24px 16px 56px",maxWidth:430,margin:"0 auto"}}>
        <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:16}}>
          <button onClick={onBack} style={S.btn(false,false)}>← Nutrición</button>
        </div>
        <div style={{textAlign:"center",marginBottom:24}}>
          <div style={{fontSize:28,marginBottom:6}}>🍳</div>
          <div style={{fontSize:14,fontWeight:700,color:G.text,letterSpacing:1,fontFamily:"'Courier New',monospace"}}>
            COCINA
          </div>
          <div style={{fontSize:11,color:G.textDim,marginTop:6}}>
            Elegí una receta para calcular porciones y verificar tu stock
          </div>
        </div>
        <button onClick={onVerRecetas}
          style={{width:"100%",padding:"12px",borderRadius:3,background:G.goldDim,
            border:`1px solid ${G.goldMid}`,color:G.gold,fontSize:12,fontWeight:600,cursor:"pointer"}}>
          📖 IR A RECETAS
        </button>
      </div>
    );
  }

  const porciones = parseFloat(porcionesDeseadas) || 0;
  const tuppers = parseInt(cantTuppers) || 1;
  const factor = receta.porcionesBase > 0 ? porciones / receta.porcionesBase : 0;

  // En modo vinculado (default), mover uno mueve el otro — así "pasar de 8 a 6" recalcula
  // TODO junto: cuánto cocinar en total Y cuánto le toca a cada tupper, en un solo gesto.
  function setCantidad(valor) {
    setCantTuppers(valor);
    if (vinculado) setPorcionesDeseadas(valor);
  }

  const nutricionTotal = {
    kcal: receta.nutricion.kcal * factor,
    carbs: receta.nutricion.carbs * factor,
    prot: receta.nutricion.prot * factor,
    grasas: receta.nutricion.grasas * factor,
  };
  const nutricionPorPorcion = porciones > 0 ? {
    kcal: nutricionTotal.kcal / porciones,
    carbs: nutricionTotal.carbs / porciones,
    prot: nutricionTotal.prot / porciones,
    grasas: nutricionTotal.grasas / porciones,
  } : { kcal:0, carbs:0, prot:0, grasas:0 };

  // Reparto por tupper — divide la nutrición total y cada ingrediente entre la cantidad de tuppers
  const nutricionPorTupper = tuppers > 0 ? {
    kcal: nutricionTotal.kcal / tuppers,
    carbs: nutricionTotal.carbs / tuppers,
    prot: nutricionTotal.prot / tuppers,
    grasas: nutricionTotal.grasas / tuppers,
  } : { kcal:0, carbs:0, prot:0, grasas:0 };

  const ingredientesPorTupper = receta.ingredientes.map(ing => ({
    nombre: ing.nombre,
    cantidad: tuppers > 0 ? (ing.cantidad * factor) / tuppers : 0,
    unidad: ing.unidad,
  }));

  // Verificación contra Stock — cuánto necesito vs cuánto tengo
  const verificacion = receta.ingredientes.map(ing => {
    const necesario = ing.cantidad * factor;
    const key = vpNormalizarNombre(ing.nombre);
    const enStock = stock.find(s => vpNormalizarNombre(s.nombre)===key && s.unidad===ing.unidad);
    const disponible = enStock?.cantidad || 0;
    const falta = Math.max(0, necesario - disponible);
    return { ...ing, necesario, disponible, falta, alcanza: falta===0 };
  });
  const faltantes = verificacion.filter(v=>!v.alcanza);
  const todoDisponible = faltantes.length===0;

  async function descontarDeStock() {
    if (!firebaseOk || descontado) return;
    let nuevoStock = [...stock];
    verificacion.forEach(v => {
      const key = vpNormalizarNombre(v.nombre);
      const idx = nuevoStock.findIndex(s=>vpNormalizarNombre(s.nombre)===key && s.unidad===v.unidad);
      if (idx>=0) {
        nuevoStock[idx] = { ...nuevoStock[idx], cantidad: Math.max(0, nuevoStock[idx].cantidad - v.necesario), actualizado:Date.now() };
      }
    });
    setStock(nuevoStock);
    try { await setDoc(doc(db, vpStockPath()), { items: nuevoStock }); } catch(e) {}

    // Guardamos el resultado de cocinar — qué tuppers quedaron listos, con su info,
    // para poder verlos después desde el registro diario de Nutrición.
    // Se agrega al historial consolidado de tuppers preparados (no se pisa lo anterior).
    if (firebaseOk) {
      try {
        const snapT = await getDoc(doc(db, vpTuppersPreparadosPath()));
        const preparadosAct = snapT.exists() ? snapT.data().items || [] : [];
        const nuevoTupperLote = {
          id: `${Date.now()}_${Math.random().toString(36).slice(2,6)}`,
          recetaNombre: receta.nombre, porciones, cantTuppers: tuppers,
          nutricionPorTupper, ingredientesPorTupper, fecha: Date.now(), consumidos: 0,
        };
        await setDoc(doc(db, vpTuppersPreparadosPath()), { items: [...preparadosAct, nuevoTupperLote] });
      } catch(e) {}
    }

    setDescontado(true);
  }

  const fmt = n => n.toLocaleString("es-AR",{minimumFractionDigits:0,maximumFractionDigits:1});

  return (
    <div style={{minHeight:"100vh",background:G.bg,fontFamily:"system-ui,sans-serif",
      padding:"24px 16px 56px",maxWidth:430,margin:"0 auto"}}>

      <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:16}}>
        <button onClick={()=>{setReceta(null);onLimpiarSeleccion?.();}} style={S.btn(false,false)}>← Recetas</button>
        <button onClick={onBack} style={{...S.btn(false,false),marginLeft:"auto"}}>Salir</button>
      </div>

      <div style={{textAlign:"center",marginBottom:16}}>
        <div style={{fontSize:28,marginBottom:6}}>🍳</div>
        <div style={{fontSize:14,fontWeight:700,color:G.text,letterSpacing:1}}>{receta.nombre.toUpperCase()}</div>
      </div>

      {/* Control unificado: en modo simple, 1 número mueve porciones Y tuppers juntos */}
      <div style={{border:`1px solid ${G.border}`,borderRadius:4,padding:"14px",background:G.surf,marginBottom:8}}>
        <div style={{fontSize:9,color:G.gold,letterSpacing:2,marginBottom:8}}>
          {vinculado ? "🍱 TUPPERS A PREPARAR" : "PORCIONES A COCINAR"}
        </div>
        <div style={{display:"flex",alignItems:"center",gap:10}}>
          <button onClick={()=>setCantidad(String(Math.max(1,tuppers-1)))}
            style={{width:36,height:36,borderRadius:3,background:G.surf2,border:`1px solid ${G.border}`,
              color:G.text,fontSize:18,cursor:"pointer"}}>−</button>
          <input value={vinculado?cantTuppers:porcionesDeseadas}
            onChange={e=>vinculado?setCantidad(e.target.value):setPorcionesDeseadas(e.target.value)}
            type="text" inputMode="decimal"
            style={{flex:1,fontSize:22,fontWeight:700,textAlign:"center",
              border:`1px solid ${G.border}`,borderRadius:3,padding:"8px",
              background:G.surf2,color:G.gold,outline:"none",fontFamily:"inherit"}}/>
          <button onClick={()=>setCantidad(String(tuppers+1))}
            style={{width:36,height:36,borderRadius:3,background:G.surf2,border:`1px solid ${G.border}`,
              color:G.text,fontSize:18,cursor:"pointer"}}>+</button>
        </div>
        <div style={{fontSize:10,color:G.textDim,marginTop:6,textAlign:"center"}}>
          {vinculado
            ? `Receta cargada para ${receta.porcionesBase} tuppers · se recalcula todo (ingredientes y macros por tupper) al cambiar este número`
            : `Receta original rinde ${receta.porcionesBase} porciones`}
        </div>
      </div>

      {!vinculado && (
        <div style={{border:`1px solid ${G.border}`,borderRadius:4,padding:"14px",background:G.surf,marginBottom:8}}>
          <div style={{fontSize:9,color:G.gold,letterSpacing:2,marginBottom:8}}>REPARTIR EN CUÁNTOS TUPPERS</div>
          <div style={{display:"flex",alignItems:"center",gap:10}}>
            <button onClick={()=>setCantTuppers(String(Math.max(1,tuppers-1)))}
              style={{width:36,height:36,borderRadius:3,background:G.surf2,border:`1px solid ${G.border}`,
                color:G.text,fontSize:18,cursor:"pointer"}}>−</button>
            <input value={cantTuppers} onChange={e=>setCantTuppers(e.target.value)}
              type="text" inputMode="numeric"
              style={{flex:1,fontSize:22,fontWeight:700,textAlign:"center",
                border:`1px solid ${G.border}`,borderRadius:3,padding:"8px",
                background:G.surf2,color:G.gold,outline:"none",fontFamily:"inherit"}}/>
            <button onClick={()=>setCantTuppers(String(tuppers+1))}
              style={{width:36,height:36,borderRadius:3,background:G.surf2,border:`1px solid ${G.border}`,
                color:G.text,fontSize:18,cursor:"pointer"}}>+</button>
          </div>
          <div style={{fontSize:10,color:G.textDim,marginTop:6,textAlign:"center"}}>
            📦 {tuppers} tupper{tuppers!==1?"s":""} · {fmt(porciones/tuppers)} porción{porciones/tuppers!==1?"es":""} cada uno
          </div>
        </div>
      )}

      <div style={{textAlign:"center",marginBottom:14}}>
        <button onClick={()=>setVinculado(v=>!v)}
          style={{fontSize:9,color:G.textDim,background:"none",border:"none",
            cursor:"pointer",textDecoration:"underline"}}>
          {vinculado ? "Modo avanzado: usar cantidad de porciones distinta a la de tuppers" : "Volver al modo simple (porciones = tuppers)"}
        </button>
      </div>

      {/* Información nutricional */}
      <div style={{border:`1px solid ${G.border}`,borderRadius:4,padding:"14px",background:G.surf,marginBottom:14}}>
        <div style={{fontSize:9,color:G.gold,letterSpacing:2,marginBottom:10}}>INFORMACIÓN NUTRICIONAL</div>
        <div style={{display:"grid",gridTemplateColumns:vinculado?"1fr 1fr":"1fr 1fr 1fr",gap:6}}>
          {!vinculado && (
            <div>
              <div style={{fontSize:9,color:G.textDim,marginBottom:6,letterSpacing:1}}>POR PORCIÓN</div>
              {[["Kcal",nutricionPorPorcion.kcal,""],["Carbs",nutricionPorPorcion.carbs,"g"],
                ["Prot",nutricionPorPorcion.prot,"g"],["Grasas",nutricionPorPorcion.grasas,"g"]].map(([lbl,val,u])=>(
                <div key={lbl} style={{display:"flex",justifyContent:"space-between",fontSize:10,padding:"3px 0"}}>
                  <span style={{color:G.textSec}}>{lbl}</span>
                  <span style={{color:G.text,fontWeight:600}}>{fmt(val)}{u}</span>
                </div>
              ))}
            </div>
          )}
          <div>
            <div style={{fontSize:9,color:G.gold,marginBottom:6,letterSpacing:1}}>POR TUPPER</div>
            {[["Kcal",nutricionPorTupper.kcal,""],["Carbs",nutricionPorTupper.carbs,"g"],
              ["Prot",nutricionPorTupper.prot,"g"],["Grasas",nutricionPorTupper.grasas,"g"]].map(([lbl,val,u])=>(
              <div key={lbl} style={{display:"flex",justifyContent:"space-between",fontSize:10,padding:"3px 0"}}>
                <span style={{color:G.textSec}}>{lbl}</span>
                <span style={{color:G.gold,fontWeight:700}}>{fmt(val)}{u}</span>
              </div>
            ))}
          </div>
          <div>
            <div style={{fontSize:9,color:G.textDim,marginBottom:6,letterSpacing:1}}>TOTAL</div>
            {[["Kcal",nutricionTotal.kcal,""],["Carbs",nutricionTotal.carbs,"g"],
              ["Prot",nutricionTotal.prot,"g"],["Grasas",nutricionTotal.grasas,"g"]].map(([lbl,val,u])=>(
              <div key={lbl} style={{display:"flex",justifyContent:"space-between",fontSize:10,padding:"3px 0"}}>
                <span style={{color:G.textSec}}>{lbl}</span>
                <span style={{color:G.text,fontWeight:600}}>{fmt(val)}{u}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Ingredientes por tupper */}
      <div style={{border:`1px solid ${G.goldMid}`,borderRadius:4,padding:"14px",background:G.goldDim,marginBottom:14}}>
        <div style={{fontSize:9,color:G.gold,letterSpacing:2,marginBottom:10}}>📦 CADA TUPPER LLEVA</div>
        {ingredientesPorTupper.map((ing,i) => (
          <div key={i} style={{display:"flex",justifyContent:"space-between",
            padding:"6px 0",borderBottom:i<ingredientesPorTupper.length-1?`1px solid ${G.goldMid}`:"none"}}>
            <span style={{fontSize:12,color:G.text,textTransform:"capitalize"}}>{ing.nombre}</span>
            <span style={{fontSize:12,color:G.gold,fontWeight:600}}>
              {fmt(ing.cantidad)} {VP_UNIDADES.find(u=>u.id===ing.unidad)?.label}
            </span>
          </div>
        ))}
      </div>

      {/* Verificación de stock */}
      <div style={{border:`1px solid ${todoDisponible?"#7AB85A44":"#C9724C44"}`,borderRadius:4,
        padding:"14px",background:todoDisponible?G.okBg:"#1a050008",marginBottom:14}}>
        <div style={{fontSize:9,color:todoDisponible?"#7AB85A":"#C9724C",letterSpacing:2,marginBottom:10}}>
          {todoDisponible ? "✓ TENÉS TODO EN STOCK" : `⚠ FALTAN ${faltantes.length} INGREDIENTE${faltantes.length>1?"S":""}`}
        </div>
        {verificacion.map((v,i) => (
          <div key={i} style={{display:"flex",justifyContent:"space-between",alignItems:"center",
            padding:"6px 0",borderBottom:i<verificacion.length-1?`1px solid ${G.border}`:"none"}}>
            <span style={{fontSize:12,color:G.text,textTransform:"capitalize"}}>{v.nombre}</span>
            <div style={{textAlign:"right"}}>
              <span style={{fontSize:11,color:v.alcanza?"#7AB85A":"#C9724C",fontWeight:600}}>
                {fmt(v.necesario)} {VP_UNIDADES.find(u=>u.id===v.unidad)?.label}
              </span>
              {!v.alcanza && (
                <div style={{fontSize:9,color:"#C9724C"}}>
                  faltan {fmt(v.falta)} {VP_UNIDADES.find(u=>u.id===v.unidad)?.label}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Botón cocinar — descuenta del stock y guarda los tuppers preparados */}
      <button onClick={descontarDeStock} disabled={descontado}
        style={{width:"100%",padding:"12px",borderRadius:3,
          background:descontado?G.surf2:G.gold,
          border:descontado?`1px solid ${G.border}`:"none",
          color:descontado?G.textDim:G.bg,fontSize:13,fontWeight:700,letterSpacing:1,
          cursor:descontado?"default":"pointer"}}>
        {descontado ? `✓ ${tuppers} TUPPER${tuppers!==1?"S":""} LISTO${tuppers!==1?"S":""}` : "🍳 COCINAR Y ARMAR TUPPERS"}
      </button>
      <div style={{fontSize:10,color:G.textDim,marginTop:8,textAlign:"center"}}>
        Si algo no coincide, podés ajustarlo manualmente después en 📦 Stock
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// PREPARAR TUPPERS — flujo completo en una sola pantalla:
//   1) Ingredientes en crudo, agrupados en componentes (pollo / mix papa-zanahoria /
//      mix verdes), con lo que hay en Stock a la vista.
//   2) Cocción: pesás cada componente ya cocido (tarando la olla). Si no lo pesás,
//      se estima con factores típicos crudo→cocido.
//   3) Reparto: cuántos gramos COCIDOS de cada componente van en cada tupper, con
//      los macros del tupper comparados contra el objetivo del Plan.
//   4) Guardar: descuenta del Stock y deja el lote en "Tuppers preparados".
// Además, modo "Planificar compra": pedís X g cocido por tupper y te dice cuánto
// comprar en crudo (y cuánto te falta según el Stock).
// Los macros se calculan siempre sobre el peso CRUDO (al cocinar cambia el agua,
// no los nutrientes).
// ═══════════════════════════════════════════════════════════════════════════════
function vpPrepararTuppersPath() {
  return "vida_personal/_nutricion/preparar_tuppers/actual";
}

// Factores cocido ÷ crudo típicos (hervido / al horno sin dorar de más). Orientativos:
// el factor real lo da la balanza en el paso 2 y queda guardado por componente.
const VP_PREP_FACTORES = [
  { claves:["pechuga","pollo","suprema"], f:0.73 },
  { claves:["muslo"], f:0.70 },
  { claves:["carne","lomo","bife","nalga","peceto","cuadril","picada","vacun","cerdo","solomillo"], f:0.72 },
  { claves:["pescado","merluza","salmon","atun"], f:0.80 },
  { claves:["arroz"], f:2.6 },
  { claves:["fideo","pasta","tallarin"], f:2.3 },
  { claves:["lenteja","garbanzo","poroto","legumbre"], f:2.7 },
  { claves:["quinoa"], f:2.8 },
  { claves:["avena"], f:2.5 },
  { claves:["papa","batata","boniato"], f:0.95 },
  { claves:["zanahoria","calabaza","zapallo anco","zapallo"], f:0.90 },
  { claves:["zapallito","calabacin","zucchini"], f:0.80 },
  { claves:["morron","pimiento"], f:0.75 },
  { claves:["cebolla","puerro","verdeo"], f:0.70 },
  { claves:["brocoli","coliflor","chaucha"], f:0.90 },
  { claves:["espinaca","acelga","hoja"], f:0.60 },
  { claves:["champi","hongo","seta"], f:0.60 },
  { claves:["huevo"], f:1.0 },
  { claves:["aceite"], f:1.0 },
];
function vpFactorCoccion(nombre) {
  const n = vpNormalizarNombre(nombre||"").normalize("NFD").replace(/[̀-ͯ]/g,"");
  const hit = VP_PREP_FACTORES.find(x => x.claves.some(c => n.includes(c)));
  return hit ? hit.f : 0.85;
}

// Valores de referencia (por 100 g crudo) para lo que suele faltar en la Tabla
// nutricional. Solo se usan si el ingrediente no está en tu 📊 Tabla.
const VP_REF_EXTRA = [
  { claves:["aceite"],             nombre:"Aceite de oliva",   prot:0,   kcal:884, carbs:0,  grasas:100 },
  { claves:["arroz integral"],     nombre:"Arroz integral",    prot:7.5, kcal:360, carbs:76, grasas:2.7 },
  { claves:["arroz"],              nombre:"Arroz blanco",      prot:7,   kcal:360, carbs:79, grasas:0.6 },
  { claves:["fideo","pasta"],      nombre:"Fideos secos",      prot:12,  kcal:360, carbs:72, grasas:1.5 },
  { claves:["batata","boniato"],   nombre:"Batata",            prot:1.6, kcal:86,  carbs:20, grasas:0.1 },
  { claves:["lenteja"],            nombre:"Lentejas secas",    prot:24,  kcal:350, carbs:60, grasas:1 },
  { claves:["garbanzo"],           nombre:"Garbanzos secos",   prot:19,  kcal:364, carbs:61, grasas:6 },
  { claves:["quinoa"],             nombre:"Quinoa",            prot:14,  kcal:368, carbs:64, grasas:6 },
  { claves:["palta","aguacate"],   nombre:"Palta",             prot:2,   kcal:160, carbs:9,  grasas:15 },
  { claves:["calabaza","zapallo"], nombre:"Calabaza / zapallo",prot:1,   kcal:26,  carbs:6.5,grasas:0.1 },
  { claves:["merluza","pescado"],  nombre:"Merluza",           prot:17,  kcal:85,  carbs:0,  grasas:1.5 },
  { claves:["atun"],               nombre:"Atún al natural",   prot:26,  kcal:116, carbs:0,  grasas:1 },
  { claves:["chaucha"],            nombre:"Chauchas",          prot:1.8, kcal:31,  carbs:7,  grasas:0.2 },
  { claves:["acelga"],             nombre:"Acelga",            prot:1.8, kcal:19,  carbs:3.7,grasas:0.2 },
];
// Macros de G gramos crudos de un ingrediente: primero tu Tabla, después la referencia extra.
function vpMacrosCrudo(nombre, gramos) {
  if (!nombre?.trim() || !gramos) return null;
  const calc = vpCalcularNutricionIngrediente(nombre, gramos/1000, "kg");
  if (calc) return calc;
  const n = vpNormalizarNombre(nombre).normalize("NFD").replace(/[̀-ͯ]/g,"");
  const ref = VP_REF_EXTRA.find(x => x.claves.some(c => n.includes(c)));
  if (!ref) return null;
  const k = gramos/100;
  return { kcal:ref.kcal*k, carbs:ref.carbs*k, prot:ref.prot*k, grasas:ref.grasas*k, encontrado:true, alimentoUsado:ref.nombre };
}

// Desayuno diario por defecto: 4 huevos fritos con manteca light + 2 Rapiditas con
// 2 cdas de Finlandia light. Valores aproximados, editables en la pantalla.
const VP_PREP_DESAYUNO = { id:"desayuno", texto:"Desayuno: 4 huevos fritos (manteca light) + 2 Rapiditas con Finlandia light", kcal:"610", prot:"34", carbs:"38", grasas:"33" };
// Media mañana: 2-3 galletas de arroz (≈2,5), cada una con 1 cda de mermelada de arándanos y Finlandia light.
const VP_PREP_COLACION = { id:"colacion", texto:"Media mañana: 2-3 galletas de arroz con mermelada de arándanos y Finlandia light", kcal:"250", prot:"6", carbs:"44", grasas:"5" };
// Objetivo diario sugerido para 83,5 kg / 1,80 m / 25 años / CrossFit 3+ por semana, déficit moderado
// (gasto estimado ~2.850 kcal). Se puede pasar al Winter Arc con un botón.
const VP_PREP_OBJ_SUGERIDO = { kcal:2400, prot:180, carbs:260, grasas:70 };
// Comidas de la fuente (almuerzo/cena) dentro del reparto del Winter Arc
function vpPrepComidasFuente(reparto) {
  const r = reparto || [];
  const t = r.filter(x => String(x.id).startsWith("tupper"));
  return t.length ? t : r.filter(x => x.id !== "desayuno" && x.id !== "colacion");
}

const VP_PREP_EJEMPLO = [
  { id:"c1", nombre:"Pollo", ingredientes:[{ nombre:"Pechuga de Pollo (sin piel)", crudo:"1000" }], cocido:"", objetivo:"" },
  { id:"c2", nombre:"Mix papa y zanahoria", ingredientes:[{ nombre:"Papa", crudo:"700" },{ nombre:"Zanahoria", crudo:"350" }], cocido:"", objetivo:"" },
  { id:"c3", nombre:"Mix verdes", ingredientes:[{ nombre:"Zapallito verde (Calabacín)", crudo:"1300" },{ nombre:"Morrón (Pimiento)", crudo:"300" },{ nombre:"Cebolla", crudo:"400" }], cocido:"", objetivo:"" },
];

function VpPrepararTuppers({ onBack, onAbrirStock, onAbrirTabla }) {
  const [modo, setModo]               = useState("cocinar"); // cocinar | compra
  const [componentes, setComponentes] = useState(VP_PREP_EJEMPLO);
  const [nTuppers, setNTuppers]       = useState("4");
  const [aceite, setAceite]           = useState("0");       // cucharadas de aceite por tupper al servir
  const [misFactores, setMisFactores] = useState({});        // { "pollo": 0.71 } por nombre de componente
  // Comidas fijas de todos los días (desayuno, media mañana): se descuentan del objetivo diario
  // antes de calcular cuánto servirte de las fuentes en almuerzo y cena.
  const [fijas, setFijas]             = useState([VP_PREP_DESAYUNO, VP_PREP_COLACION]);
  const [editFija, setEditFija]       = useState(null);
  const [reparto, setReparto]         = useState("objetivo"); // objetivo | iguales
  const [avisoPlan, setAvisoPlan]     = useState(null);
  const [nombreLote, setNombreLote]   = useState("");
  const [descontar, setDescontar]     = useState(true);
  const [stock, setStock]             = useState([]);
  const [plan, setPlan]               = useState(null);
  const [tablaLista, setTablaLista]   = useState(!!vpTablaNutricionalCache);
  const [loading, setLoading]         = useState(true);
  const [guardado, setGuardado]       = useState(null);      // texto de confirmación
  const [guardando, setGuardando]     = useState(false);

  useEffect(() => {
    if (!vpTablaNutricionalCache) vpCargarTablaNutricional().then(()=>setTablaLista(true)); else setTablaLista(true);
    planCargarEstado().then(setPlan).catch(()=>{});
    if (!firebaseOk) { setLoading(false); return; }
    Promise.all([
      getDoc(doc(db, vpPrepararTuppersPath())).catch(()=>null),
      getDoc(doc(db, vpStockPath())).catch(()=>null),
    ]).then(([snapP, snapS]) => {
      if (snapP?.exists()) {
        const d = snapP.data();
        if (d.componentes?.length) setComponentes(d.componentes);
        if (d.nTuppers) setNTuppers(String(d.nTuppers));
        if (d.aceite != null) setAceite(String(d.aceite));
        if (d.misFactores) setMisFactores(d.misFactores);
        if (d.fijas?.length) setFijas(d.fijas);
        else if (d.desayuno) setFijas([{ ...VP_PREP_DESAYUNO, ...d.desayuno, id:"desayuno" }, VP_PREP_COLACION]);
        if (d.reparto) setReparto(d.reparto);
      }
      if (snapS?.exists()) setStock(snapS.data().items || []);
      setLoading(false);
    });
  }, []);

  // Autoguardado: la próxima vez arrancás con tu último tupper cargado ("mi tupper base")
  useEffect(() => {
    if (loading || !firebaseOk) return;
    const t = setTimeout(() => {
      setDoc(doc(db, vpPrepararTuppersPath()), {
        componentes, nTuppers: parseInt(nTuppers)||1, aceite: planNum(aceite)||0, misFactores, fijas, reparto,
      }).catch(()=>{});
    }, 700);
    return () => clearTimeout(t);
  }, [JSON.stringify(componentes), nTuppers, aceite, JSON.stringify(misFactores), JSON.stringify(fijas), reparto, loading]);

  const fmt  = n => (n==null||isNaN(n)) ? "–" : n.toLocaleString("es-AR",{maximumFractionDigits:0});
  const fmt1 = n => (n==null||isNaN(n)) ? "–" : n.toLocaleString("es-AR",{maximumFractionDigits:1});
  const N = Math.max(1, parseInt(nTuppers) || 1);
  const cdasAceite = Math.max(0, planNum(aceite) || 0);
  const claveComp = c => vpNormalizarNombre(c.nombre || "componente");

  // ── Stock: buscar lo que hay de cada ingrediente (en gramos) ─────────────────
  function enStock(nombre) {
    const key = vpNormalizarNombre(nombre||"");
    if (!key) return null;
    const base = key.split(" (")[0];
    const it = stock.find(s => vpNormalizarNombre(s.nombre)===key)
      || stock.find(s => { const sn = vpNormalizarNombre(s.nombre); return sn.includes(base) || base.includes(sn); });
    if (!it) return null;
    const g = (it.unidad==="kg"||it.unidad==="lts") ? (it.cantidad||0)*1000 : null;
    return { item: it, gramos: g };
  }

  // ── Cálculo por componente ───────────────────────────────────────────────────
  function calcularComponente(c) {
    const ings = c.ingredientes.map(i => ({ ...i, g: planNum(i.crudo) || 0 }));
    const crudoTotal = ings.reduce((a,i)=>a+i.g, 0);
    const faltan = [];
    const macros = ings.reduce((acc,i) => {
      if (!i.g || !i.nombre?.trim()) return acc;
      const m = vpMacrosCrudo(i.nombre, i.g);
      if (!m) { faltan.push(i.nombre); return acc; }
      return { kcal:acc.kcal+m.kcal, carbs:acc.carbs+m.carbs, prot:acc.prot+m.prot, grasas:acc.grasas+m.grasas };
    }, { kcal:0, carbs:0, prot:0, grasas:0 });
    const cocidoEstimado = ings.reduce((a,i)=>a + i.g*vpFactorCoccion(i.nombre), 0);
    const factorGuardado = misFactores[claveComp(c)];
    const cocidoReal = planNum(c.cocido);
    const pesado = !!(cocidoReal && cocidoReal > 0);
    const cocidoTotal = pesado ? cocidoReal
      : (factorGuardado ? crudoTotal*factorGuardado : cocidoEstimado);
    const factor = crudoTotal > 0 ? cocidoTotal / crudoTotal : (factorGuardado || 0.85);
    return { ings, crudoTotal, macros, faltan, cocidoTotal, factor, pesado, usaMiFactor: !pesado && !!factorGuardado };
  }
  const calc = componentes.map(calcularComponente);

  const aceiteMacros = { kcal: 88*cdasAceite, carbs:0, prot:0, grasas: 10*cdasAceite }; // 1 cda ≈ 10 g
  const sumar = (a,b) => ({ kcal:a.kcal+b.kcal, carbs:a.carbs+b.carbs, prot:a.prot+b.prot, grasas:a.grasas+b.grasas });
  const cero = { kcal:0, carbs:0, prot:0, grasas:0 };
  const faltanEnTabla = [...new Set(calc.flatMap(r=>r.faltan))];
  const fijasTot = fijas.reduce((acc,f)=>sumar(acc,{ kcal:planNum(f.kcal)||0, prot:planNum(f.prot)||0, carbs:planNum(f.carbs)||0, grasas:planNum(f.grasas)||0 }), cero);

  // ── Objetivo por comida de fuente: (objetivo del día − comidas fijas) ÷ almuerzo/cena ──
  let objetivo = null, objetivoDia = null, comidasTupper = 0;
  if (plan) {
    const perfil = plan.perfil;
    const deFuente = vpPrepComidasFuente(plan.reparto);
    comidasTupper = deFuente.length;
    if (deFuente.length) {
      const n = deFuente.length;
      const resto = k => Math.max(0, (planNum(perfil[k])||0) - fijasTot[k]) / n;
      objetivo = { kcal:resto("kcal"), carbs:resto("carbs"), prot:resto("prot"), grasas:resto("grasas") };
    }
    objetivoDia = { kcal: planNum(perfil.kcal)||0, prot: planNum(perfil.prot)||0, carbs: planNum(perfil.carbs)||0, grasas: planNum(perfil.grasas)||0 };
  }

  // ── Cuánto servirte de cada fuente ──────────────────────────────────────────
  // Por gramo COCIDO de cada fuente (los macros salen del crudo, repartidos en lo cocido)
  const porGramo = calc.map(r => r.cocidoTotal > 0
    ? { kcal:r.macros.kcal/r.cocidoTotal, prot:r.macros.prot/r.cocidoTotal, carbs:r.macros.carbs/r.cocidoTotal, grasas:r.macros.grasas/r.cocidoTotal }
    : cero);
  // Tipo de fuente: proteica, de carbos o verdura (casi sin calorías, va "libre")
  const tipos = porGramo.map((m,i) => {
    if (!calc[i].cocidoTotal || !m.kcal) return "verdura";
    if (m.prot*4 >= 0.45*m.kcal) return "prot";
    if (m.kcal*100 < 40) return "verdura";
    return "carbs";
  });
  const parejo = calc.map(r => r.cocidoTotal / N);
  // Porción según tu objetivo: la fuente proteica cubre la proteína que falta, la de carbos
  // los carbos que faltan; la verdura se reparte pareja en las porciones que dura la proteína.
  let ideal = [...parejo];
  if (objetivo) {
    for (let it = 0; it < 6; it++) {
      const aporte = (k, filtro) => ideal.reduce((a,g,i)=> filtro(i) ? a + porGramo[i][k]*g : a, 0);
      const ajustar = (tipo, k) => {
        const idx = tipos.map((t,i)=>t===tipo?i:-1).filter(i=>i>=0 && calc[i].cocidoTotal>0);
        if (!idx.length) return;
        const falta = objetivo[k] - aporte(k, i => !idx.includes(i));
        const base = idx.reduce((a,i)=>a + porGramo[i][k]*calc[i].cocidoTotal, 0);
        if (base <= 0) return;
        const frac = Math.max(0, falta) / base; // misma fracción de cada fuente de ese tipo
        idx.forEach(i => { ideal[i] = frac * calc[i].cocidoTotal; });
      };
      ajustar("prot", "prot");
      ajustar("carbs", "carbs");
      const durProt = tipos.map((t,i)=> t==="prot" && ideal[i]>0 ? calc[i].cocidoTotal/ideal[i] : null).filter(x=>x);
      const dur = durProt.length ? Math.min(...durProt) : N;
      tipos.forEach((t,i) => { if (t==="verdura") ideal[i] = calc[i].cocidoTotal / Math.max(1, dur); });
    }
  }
  const usarObjetivo = reparto === "objetivo" && !!objetivo;
  const porcion = usarObjetivo ? ideal : parejo;
  const duraciones = calc.map((r,i) => porcion[i] > 0 ? r.cocidoTotal / porcion[i] : null);
  const durNoVerdura = duraciones.filter((d,i) => d && tipos[i] !== "verdura");
  const porcionesLote = usarObjetivo ? Math.max(1, Math.floor(durNoVerdura.length ? Math.min(...durNoVerdura) : N)) : N;
  const porTupper = sumar(porGramo.reduce((acc,m,i)=>sumar(acc,{ kcal:m.kcal*porcion[i], prot:m.prot*porcion[i], carbs:m.carbs*porcion[i], grasas:m.grasas*porcion[i] }), cero), aceiteMacros);

  // ── Pasar el objetivo sugerido + comidas fijas al Winter Arc ────────────────
  async function actualizarWinterArc() {
    const est = await planCargarEstado();
    const obj = VP_PREP_OBJ_SUGERIDO;
    est.perfil = { ...est.perfil, kcal:obj.kcal, prot:obj.prot, carbs:obj.carbs, grasas:obj.grasas };
    const pct = f => Math.round(((planNum(f?.kcal)||0) / obj.kcal) * 1000) / 10;
    const viejo = id => (est.reparto||[]).find(r => r.id === id) || {};
    const des = fijas.find(f=>f.id==="desayuno"), col = fijas.find(f=>f.id==="colacion");
    const resto = Math.max(0, 100 - pct(des) - pct(col));
    est.reparto = [
      { ...viejo("desayuno"), id:"desayuno", label:viejo("desayuno").label||"Desayuno", hora:viejo("desayuno").hora||"07:30", pct:pct(des), nota:(des?.texto||"").replace(/^Desayuno:\s*/,"") },
      ...(col ? [{ ...viejo("colacion"), id:"colacion", label:"Media mañana", hora:viejo("colacion").hora||"10:30", pct:pct(col), nota:(col.texto||"").replace(/^Media mañana:\s*/,"") }] : []),
      { ...viejo("tupper1"), id:"tupper1", label:viejo("tupper1").label||"Almuerzo (fuente)", hora:viejo("tupper1").hora||"13:00", pct:Math.round(resto*5)/10, nota:"Servido de las fuentes: proteína + papa/zanahoria + verdes" },
      { ...viejo("tupper2"), id:"tupper2", label:viejo("tupper2").label||"Cena (fuente)", hora:viejo("tupper2").hora||"20:30", pct:Math.round(resto*5)/10, nota:"Servido de las fuentes: proteína + papa/zanahoria + verdes" },
    ];
    await planGuardarEstado(est);
    setPlan(est);
    setAvisoPlan(`✓ Winter Arc actualizado: ${fmt(obj.kcal)} kcal · ${obj.prot} P · ${obj.carbs} C · ${obj.grasas} G, con desayuno y media mañana en el reparto.`);
  }

  // ── Edición ─────────────────────────────────────────────────────────────────
  const updComp = (ci, fn) => setComponentes(cs => cs.map((c,j)=> j===ci ? fn({ ...c, ingredientes:[...c.ingredientes] }) : c));
  const updIng  = (ci, ii, campo, v) => updComp(ci, c => { c.ingredientes[ii] = { ...c.ingredientes[ii], [campo]: v }; return c; });

  // ── Guardar: descuenta del stock + crea el lote de tuppers preparados ───────
  async function guardarLote() {
    if (guardando) return;
    setGuardando(true);
    const nombre = nombreLote.trim() || `Fuentes ${new Date().toLocaleDateString("es-AR",{day:"numeric",month:"numeric"})}`;
    const ingredientesPorTupper = calc.map((r,i) => ({
      nombre: componentes[i].nombre || `Componente ${i+1}`,
      cantidad: Math.round(porcion[i] || 0), unidad: "g",
    })).filter(x => x.cantidad > 0);
    if (cdasAceite > 0) ingredientesPorTupper.push({ nombre:"Aceite de oliva al servir", cantidad: cdasAceite, unidad:"cda" });
    // Factores reales aprendidos
    const nuevosFactores = { ...misFactores };
    calc.forEach((r,i) => { if (r.pesado && r.crudoTotal > 0) nuevosFactores[claveComp(componentes[i])] = +r.factor.toFixed(2); });
    setMisFactores(nuevosFactores);
    let descontados = 0;
    if (firebaseOk) {
      try {
        if (descontar) {
          const snapS = await getDoc(doc(db, vpStockPath()));
          let items = snapS.exists() ? snapS.data().items || [] : [];
          calc.forEach(r => r.ings.forEach(ing => {
            if (!ing.g) return;
            const hit = enStock(ing.nombre);
            if (!hit || hit.gramos == null) return;
            items = items.map(s => s.id===hit.item.id || (s===hit.item)
              ? { ...s, cantidad: Math.max(0, +(((s.cantidad||0) - ing.g/1000)).toFixed(3)), actualizado: Date.now() } : s);
            descontados++;
          }));
          await setDoc(doc(db, vpStockPath()), { items });
          setStock(items);
        }
        const snapT = await getDoc(doc(db, vpTuppersPreparadosPath()));
        const prev = snapT.exists() ? snapT.data().items || [] : [];
        const lote = {
          id: `${Date.now()}_${Math.random().toString(36).slice(2,6)}`,
          recetaNombre: nombre, porciones: porcionesLote, cantTuppers: porcionesLote,
          nutricionPorTupper: {
            kcal: Math.round(porTupper.kcal), carbs: Math.round(porTupper.carbs),
            prot: Math.round(porTupper.prot), grasas: Math.round(porTupper.grasas),
          },
          ingredientesPorTupper, fecha: Date.now(), consumidos: 0, origen: "preparar",
        };
        await setDoc(doc(db, vpTuppersPreparadosPath()), { items: [...prev, lote] });
      } catch(e) {}
    }
    // Para la próxima: queda el mismo tupper base, sin los pesos cocidos de hoy
    setComponentes(cs => cs.map(c => ({ ...c, cocido:"" })));
    setGuardado(`✓ "${nombre}" guardado: ${porcionesLote} porcion${porcionesLote>1?"es":""}${descontar ? ` · ${descontados} ingrediente${descontados!==1?"s":""} descontado${descontados!==1?"s":""} del Stock` : ""}. Cada vez que te sirvas, marcalo en Nutrición del día.`);
    setNombreLote("");
    setGuardando(false);
  }

  // ── Planificar compra: de "g cocido por tupper" a "cuánto comprar crudo" ─────
  const compra = componentes.map((c,i) => {
    const r = calc[i];
    const objG = planNum(c.objetivo) ?? (porcion[i] > 0 ? Math.round(porcion[i]) : 0);
    const factor = r.pesado ? r.factor : misFactores[claveComp(c)] || (r.crudoTotal > 0
      ? r.ings.reduce((a,x)=>a + x.g*vpFactorCoccion(x.nombre),0) / r.crudoTotal
      : vpFactorCoccion(c.ingredientes[0]?.nombre));
    const crudoNecesario = factor > 0 ? (objG * N) / factor : 0;
    const conNombre = r.ings.filter(x => x.nombre?.trim());
    const totalProp = conNombre.reduce((a,x)=>a+x.g,0);
    const items = conNombre.map(x => {
      const share = totalProp > 0 ? x.g/totalProp : 1/conNombre.length;
      const g = crudoNecesario * share;
      const st = enStock(x.nombre);
      const tengo = st?.gramos ?? null;
      return { nombre:x.nombre, g, tengo, falta: tengo==null ? g : Math.max(0, g - tengo) };
    });
    const macros = items.reduce((acc,x)=>{ const m = vpMacrosCrudo(x.nombre, x.g); return m ? sumar(acc,m) : acc; }, cero);
    return { objG, factor, crudoNecesario, items, macros, usaMiFactor: r.pesado || !!misFactores[claveComp(c)] };
  });
  const compraPorTupper = sumar(compra.reduce((acc,c)=>sumar(acc,{ kcal:c.macros.kcal/N, carbs:c.macros.carbs/N, prot:c.macros.prot/N, grasas:c.macros.grasas/N }), cero), aceiteMacros);
  function usarCantidadesCompra() {
    setComponentes(cs => cs.map((c,i) => {
      const comp = compra[i];
      let k = 0;
      return { ...c, cocido:"", ingredientes: c.ingredientes.map(ing => {
        if (!ing.nombre?.trim()) return ing;
        const it = comp.items[k++];
        return { ...ing, crudo: it ? String(Math.round(it.g)) : ing.crudo };
      }) };
    }));
    setModo("cocinar");
    window.scrollTo?.(0,0);
  }

  // ── Piezas visuales ─────────────────────────────────────────────────────────
  const caja = (titulo, children, extra={}) => (
    <div style={{border:`1px solid ${G.border}`,borderRadius:6,padding:"12px",background:G.surf,marginBottom:12,...extra}}>
      {titulo && <div style={{fontSize:10,color:G.gold,letterSpacing:2,marginBottom:10,fontFamily:"'Courier New',monospace",fontWeight:700}}>{titulo}</div>}
      {children}
    </div>
  );
  const inp = { ...S.inp(false), fontSize:16, padding:"9px 10px" }; // 16px evita el zoom de iOS
  const btnSec = { padding:"10px 8px", borderRadius:4, border:`1px solid ${G.border}`, background:G.surf2, color:G.textSec,
    fontSize:12, fontWeight:600, cursor:"pointer", touchAction:"manipulation", WebkitTapHighlightColor:"transparent" };
  const stepper = (valor, setValor, min=0) => (
    <div style={{display:"flex",alignItems:"center",gap:8}}>
      <button onClick={()=>setValor(String(Math.max(min,(planNum(valor)||0)-1)))} style={{...btnSec,width:42,height:42,fontSize:20,padding:0}}>−</button>
      <input value={valor} onChange={e=>setValor(e.target.value)} inputMode="numeric"
        style={{...inp,width:64,textAlign:"center",fontSize:20,fontWeight:700,color:G.gold}}/>
      <button onClick={()=>setValor(String((planNum(valor)||0)+1))} style={{...btnSec,width:42,height:42,fontSize:20,padding:0}}>+</button>
    </div>
  );
  const sugerencia = {
    prot:   "más pollo o carne (+50 g cocido ≈ +16 g prot), o 2 claras",
    carbs:  "más papa (+100 g cocida ≈ +19 g carbo) o ~150 g de arroz cocido",
    grasas: "1 cda de aceite de oliva al servir (≈ 10 g de grasa) o ¼ palta",
  };
  function barrasMacros(m, obj) {
    return [["kcal","Calorías",""],["prot","Proteína","g"],["carbs","Carbohidratos","g"],["grasas","Grasas","g"]].map(([k,l,u]) => {
      const val = m[k], o = obj?.[k];
      const pct = o ? (val/o)*100 : 0;
      const ok = !o || pct >= 85;
      const alto = o && pct > 125;
      const color = !o ? G.gold : alto ? "#D4A35C" : ok ? "#7AB85A" : "#C9724C";
      return (
        <div key={k} style={{marginBottom:9}}>
          <div style={{display:"flex",justifyContent:"space-between",fontSize:12,marginBottom:3}}>
            <span style={{color:G.text}}>{l}</span>
            <span style={{color:G.textSec}}><strong style={{color}}>{fmt(val)}{u}</strong>{o ? ` / ${fmt(o)}${u}` : ""}</span>
          </div>
          {o ? <PlanBarra pct={pct} color={color} alto={5}/> : null}
          {o && !ok && k!=="kcal" && (
            <div style={{fontSize:11,color:"#C9724C",marginTop:3}}>Faltan {fmt(o-val)}{u}: sumá {sugerencia[k]}.</div>
          )}
        </div>
      );
    });
  }
  function resumenDia(m) {
    if (!objetivoDia?.kcal || !comidasTupper) return null;
    const kcalTuppers = m.kcal * comidasTupper;
    const kcalDesayuno = fijasTot.kcal;
    const totalDia = kcalTuppers + kcalDesayuno;
    const pct = totalDia / objetivoDia.kcal;
    const msg = pct < 0.8
      ? "Quedás muy por debajo de tu objetivo diario: es un déficit demasiado grande para entrenar CrossFit (menos energía y riesgo de perder músculo). Sumá carbos y algo de grasa."
      : pct > 1.1 ? "Te pasás de tu objetivo diario: para estar en déficit, bajá un poco los carbos o la grasa."
      : "✓ Quedás cerca de tu objetivo diario, que ya tiene el déficit contemplado.";
    return (
      <div style={{fontSize:11,color:pct<0.8||pct>1.1?"#C9724C":"#7AB85A",lineHeight:1.5,marginTop:6,borderTop:`1px solid ${G.border}`,paddingTop:8}}>
        Día completo: {comidasTupper} comida{comidasTupper>1?"s":""} de fuente ({fmt(kcalTuppers)} kcal) + desayuno y media mañana ({fmt(kcalDesayuno)}) ≈ <strong>{fmt(totalDia)} kcal</strong> de {fmt(objetivoDia.kcal)} objetivo. {msg}
      </div>
    );
  }

  if (loading) {
    return <div style={{minHeight:"100vh",background:G.bg,color:G.textDim,display:"flex",alignItems:"center",justifyContent:"center",
      fontFamily:"'Courier New',monospace",letterSpacing:2,fontSize:11}}>CARGANDO...</div>;
  }

  const listaNombres = [...new Set([
    ...stock.filter(s => VP_SECTORES_ALIMENTO.includes(s.sector) || !s.sector).map(s=>s.nombre),
    ...(vpTablaNutricionalCache || VP_TABLA_NUTRICIONAL_SEED).map(a=>a.nombre),
  ])];

  return (
    <div style={{minHeight:"100vh",background:G.bg,fontFamily:"system-ui,sans-serif",color:G.text,
      padding:"20px 14px 64px",maxWidth:430,margin:"0 auto"}}>
      <datalist id="vp-prep-ingredientes">{listaNombres.map(n => <option key={n} value={n}/>)}</datalist>

      <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:14}}>
        <button onClick={onBack} style={S.btn(false,false)}>← Volver</button>
        <div style={{marginLeft:"auto",display:"flex",gap:6}}>
          <button onClick={onAbrirStock} style={S.btn(false,false)}>📦 Stock</button>
          <button onClick={onAbrirTabla} style={S.btn(false,false)}>📊 Tabla</button>
        </div>
      </div>
      <div style={{textAlign:"center",marginBottom:14}}>
        <div style={{fontSize:28}}>🍱</div>
        <div style={{fontSize:15,fontWeight:700,letterSpacing:1,fontFamily:"'Courier New',monospace"}}>COCINA Y PORCIONES</div>
        <div style={{fontSize:11,color:G.textSec,marginTop:4}}>Compra → cocción en fuentes → cuánto servirte en cada comida</div>
      </div>

      <div style={{display:"flex",gap:6,marginBottom:14}}>
        {[["cocinar","🍳 Cocinar y repartir"],["compra","🛒 Planificar compra"]].map(([id,l]) => (
          <button key={id} onClick={()=>setModo(id)}
            style={{...btnSec,flex:1,...(modo===id?{background:G.goldDim,color:G.gold,border:`1px solid ${G.goldMid}`}:{})}}>{l}</button>
        ))}
      </div>

      {guardado && (
        <div style={{border:`1px solid #5C8A4A66`,background:G.okBg,color:"#7AB85A",borderRadius:6,padding:"10px 12px",fontSize:12,marginBottom:12,lineHeight:1.5}}>
          {guardado}
          <div onClick={()=>setGuardado(null)} style={{fontSize:11,color:G.textSec,marginTop:4,textDecoration:"underline",cursor:"pointer"}}>cerrar</div>
        </div>
      )}

      {caja("🎯 OBJETIVO DIARIO", (<>
        {objetivoDia ? (
          <div style={{fontSize:12,color:G.text}}>
            Winter Arc: <strong>{fmt(objetivoDia.kcal)} kcal</strong> · {fmt(objetivoDia.prot)} P · {fmt(objetivoDia.carbs)} C · {fmt(objetivoDia.grasas)} G
          </div>
        ) : <div style={{fontSize:11,color:G.textSec}}>Cargando tu Winter Arc…</div>}
        {objetivoDia && (objetivoDia.kcal !== VP_PREP_OBJ_SUGERIDO.kcal || objetivoDia.prot !== VP_PREP_OBJ_SUGERIDO.prot
          || objetivoDia.carbs !== VP_PREP_OBJ_SUGERIDO.carbs || objetivoDia.grasas !== VP_PREP_OBJ_SUGERIDO.grasas
          || !(plan?.reparto||[]).some(r=>r.id==="colacion")) && (
          <button onClick={actualizarWinterArc} style={{...btnSec,width:"100%",marginTop:8,color:G.gold,border:`1px solid ${G.goldMid}`,background:G.goldDim}}>
            Pasar al Winter Arc el objetivo sugerido: {fmt(VP_PREP_OBJ_SUGERIDO.kcal)} kcal · {VP_PREP_OBJ_SUGERIDO.prot} P · {VP_PREP_OBJ_SUGERIDO.carbs} C · {VP_PREP_OBJ_SUGERIDO.grasas} G + desayuno y media mañana
          </button>
        )}
        {avisoPlan && <div style={{fontSize:11,color:"#7AB85A",marginTop:8}}>{avisoPlan}</div>}
      </>))}

      {caja("🍳 COMIDAS FIJAS DE TODOS LOS DÍAS", (<>
        {fijas.map((f, fi) => (
          <div key={f.id||fi} style={{marginBottom:8,paddingBottom:8,borderBottom:fi<fijas.length-1?`1px solid ${G.border}`:"none"}}>
            <div onClick={()=>setEditFija(editFija===fi?null:fi)} style={{cursor:"pointer"}}>
              <div style={{fontSize:12,color:G.text}}>{f.texto}</div>
              <div style={{fontSize:11,color:G.textSec,marginTop:3}}>
                ≈ {fmt(planNum(f.kcal))} kcal · {fmt(planNum(f.prot))} P · {fmt(planNum(f.carbs))} C · {fmt(planNum(f.grasas))} G
                <span style={{color:G.gold,textDecoration:"underline",marginLeft:6}}>{editFija===fi?"listo":"editar"}</span>
              </div>
            </div>
            {editFija===fi && (
              <div style={{marginTop:8}}>
                <input value={f.texto} onChange={e=>setFijas(fs=>fs.map((x,j)=>j===fi?{...x,texto:e.target.value}:x))} style={{...inp,marginBottom:6}}/>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:4}}>
                  {[["kcal","kcal"],["prot","prot g"],["carbs","carbo g"],["grasas","grasa g"]].map(([k,l]) => (
                    <label key={k} style={{fontSize:10,color:G.textSec}}>{l}
                      <input value={f[k]} onChange={e=>setFijas(fs=>fs.map((x,j)=>j===fi?{...x,[k]:e.target.value}:x))} inputMode="decimal" style={{...inp,padding:"7px 6px",textAlign:"center"}}/>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
        <div style={{fontSize:10,color:G.textDim}}>Total fijo: {fmt(fijasTot.kcal)} kcal · {fmt(fijasTot.prot)} P. Se descuenta del objetivo y el resto se reparte entre almuerzo y cena.</div>
      </>))}

      {(modo === "compra" || reparto === "iguales") && caja(modo==="compra" ? "¿PARA CUÁNTAS COMIDAS COMPRÁS?" : "¿EN CUÁNTAS PORCIONES LO DIVIDÍS?", (
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:10}}>
          {stepper(nTuppers, setNTuppers, 1)}
          <div style={{fontSize:11,color:G.textSec,textAlign:"right",flex:1}}>
            {comidasTupper ? `${comidasTupper} comidas de fuente por día → ${fmt1(N/comidasTupper)} día${N/comidasTupper!==1?"s":""}` : ""}
          </div>
        </div>
      ))}

      {modo === "cocinar" ? (<>
        {/* 1) INGREDIENTES + 2) COCCIÓN por componente */}
        <div style={{fontSize:10,color:G.textSec,marginBottom:8,lineHeight:1.5}}>
          <strong style={{color:G.gold}}>1)</strong> Cargá lo que vas a cocinar en <strong>crudo</strong>, agrupado como lo cocinás (cada olla/fuente = un componente).
          {" "}<strong style={{color:G.gold}}>2)</strong> Cuando esté listo, pesá cada componente <strong>cocido</strong> (tarando la olla) y anotalo.
        </div>
        {componentes.map((c, ci) => {
          const r = calc[ci];
          return (
            <div key={c.id} style={{border:`1px solid ${G.goldMid}`,borderRadius:6,padding:"12px",background:G.surf,marginBottom:12}}>
              <div style={{display:"flex",gap:6,alignItems:"center",marginBottom:8}}>
                <input value={c.nombre} onChange={e=>updComp(ci, x=>({...x,nombre:e.target.value}))} placeholder="Nombre (ej: Pollo)"
                  style={{...inp,fontWeight:700,color:G.gold}}/>
                {componentes.length > 1 && (
                  <button onClick={()=>setComponentes(cs=>cs.filter((_,j)=>j!==ci))} style={{...btnSec,padding:"9px 10px"}} title="Quitar componente">✕</button>
                )}
              </div>
              {c.ingredientes.map((ing, ii) => {
                const st = enStock(ing.nombre);
                const g = planNum(ing.crudo) || 0;
                return (
                  <div key={ii} style={{marginBottom:8}}>
                    <div style={{display:"flex",gap:6}}>
                      <input list="vp-prep-ingredientes" value={ing.nombre} onChange={e=>updIng(ci,ii,"nombre",e.target.value)}
                        placeholder="Ingrediente" style={{...inp,flex:1,minWidth:0}}/>
                      <div style={{display:"flex",alignItems:"center",gap:3,width:96,flexShrink:0}}>
                        <input value={ing.crudo} onChange={e=>updIng(ci,ii,"crudo",e.target.value)} inputMode="decimal" placeholder="0"
                          style={{...inp,textAlign:"right"}}/>
                        <span style={{fontSize:11,color:G.textDim}}>g</span>
                      </div>
                      {c.ingredientes.length > 1 && (
                        <button onClick={()=>updComp(ci, x=>{ x.ingredientes = x.ingredientes.filter((_,j)=>j!==ii); return x; })}
                          style={{background:"none",border:"none",color:G.textDim,fontSize:16,cursor:"pointer",padding:"0 4px"}}>✕</button>
                      )}
                    </div>
                    {st && (
                      <div style={{fontSize:10,marginTop:3,color: st.gramos!=null && g > st.gramos ? "#C9724C" : G.textSec}}>
                        📦 En stock: {st.gramos!=null ? `${fmt(st.gramos)} g` : `${fmt1(st.item.cantidad)} ${st.item.unidad}`}
                        {st.gramos!=null && g > st.gramos ? ` · te faltan ${fmt(g-st.gramos)} g` : ""}
                        {st.gramos!=null && !g ? (
                          <span onClick={()=>updIng(ci,ii,"crudo",String(Math.round(st.gramos)))} style={{color:G.gold,textDecoration:"underline",cursor:"pointer",marginLeft:6}}>usar todo</span>
                        ) : null}
                      </div>
                    )}
                  </div>
                );
              })}
              <button onClick={()=>updComp(ci, x=>{ x.ingredientes.push({nombre:"",crudo:""}); return x; })}
                style={{...btnSec,width:"100%",marginBottom:10,fontSize:11}}>+ ingrediente a este componente</button>

              <div style={{background:G.surf2,borderRadius:4,padding:"10px"}}>
                <div style={{fontSize:11,color:G.textSec,marginBottom:6}}>
                  Crudo total: <strong style={{color:G.text}}>{fmt(r.crudoTotal)} g</strong>
                </div>
                <div style={{display:"flex",alignItems:"center",gap:6}}>
                  <span style={{fontSize:12,color:G.text,flexShrink:0}}>⚖️ Pesó cocido</span>
                  <input value={c.cocido} onChange={e=>updComp(ci, x=>({...x,cocido:e.target.value}))} inputMode="decimal"
                    placeholder={r.crudoTotal ? `≈ ${fmt(r.cocidoTotal)}` : "g"} style={{...inp,textAlign:"right"}}/>
                  <span style={{fontSize:11,color:G.textDim}}>g</span>
                </div>
                <div style={{fontSize:10,color:G.textDim,marginTop:4}}>
                  {r.pesado ? `Factor real ×${r.factor.toLocaleString("es-AR",{maximumFractionDigits:2})} (se guarda para la próxima)`
                    : r.usaMiFactor ? `Sin pesar: estimado con tu factor de la última vez (×${r.factor.toLocaleString("es-AR",{maximumFractionDigits:2})})`
                    : r.crudoTotal ? `Sin pesar: estimado con factores típicos (×${r.factor.toLocaleString("es-AR",{maximumFractionDigits:2})})` : ""}
                </div>
              </div>
            </div>
          );
        })}
        <button onClick={()=>setComponentes(cs=>[...cs,{ id:`c${Date.now()}`, nombre:"", ingredientes:[{nombre:"",crudo:""}], cocido:"", objetivo:"" }])}
          style={{...btnSec,width:"100%",marginBottom:14}}>+ Componente (otra olla / fuente)</button>

        {/* 3) REPARTO */}
        <div style={{border:`1px solid ${G.gold}`,borderRadius:6,padding:"14px",background:G.goldDim,marginBottom:12}}>
          <div style={{fontSize:10,color:G.gold,letterSpacing:2,marginBottom:10,fontFamily:"'Courier New',monospace",fontWeight:700}}>
            3) CADA VEZ QUE TE SERVÍS (ALMUERZO O CENA)
          </div>
          <div style={{display:"flex",gap:6,marginBottom:8}}>
            {[["objetivo","🎯 Según mi objetivo"],["iguales","➗ Partes iguales"]].map(([id,l]) => (
              <button key={id} onClick={()=>setReparto(id)}
                style={{...btnSec,flex:1,fontSize:11,padding:"8px 4px",...(reparto===id?{background:G.gold,color:G.bg,border:`1px solid ${G.gold}`}:{})}}>{l}</button>
            ))}
          </div>
          {reparto==="objetivo" && !objetivo && <div style={{fontSize:11,color:G.textSec}}>Necesito tu objetivo del Winter Arc para calcular esto.</div>}
          {calc.map((r,i) => r.crudoTotal > 0 && (
            <div key={i} style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",padding:"8px 0",
              borderBottom:`1px solid ${G.goldMid}`}}>
              <div>
                <div style={{fontSize:14,color:G.text}}>{componentes[i].nombre || `Componente ${i+1}`}</div>
                <div style={{fontSize:10,color:G.textSec}}>
                  {r.pesado ? "fuente pesada" : "estimado"} · {tipos[i]==="verdura" ? "verdura (libre)" : tipos[i]==="prot" ? "proteína" : "carbos"}
                  {duraciones[i] ? ` · la fuente da ${fmt1(duraciones[i])} porciones` : ""}
                </div>
              </div>
              <div style={{fontSize:24,fontWeight:800,color:r.pesado?"#7AB85A":G.gold}}>
                {fmt(porcion[i])} <span style={{fontSize:13,fontWeight:600}}>g</span>
              </div>
            </div>
          ))}
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,paddingTop:10}}>
            <div style={{fontSize:12,color:G.text}}>🫒 Aceite de oliva al servir<div style={{fontSize:10,color:G.textSec}}>cucharadas por porción</div></div>
            {stepper(aceite, setAceite, 0)}
          </div>
          {usarObjetivo && (
            <div style={{fontSize:10,color:G.textSec,marginTop:8,lineHeight:1.5}}>
              La proteína y los carbos se calculan para llegar a tu objetivo de cada comida. La verdura se reparte pareja: comé lo que te pida el cuerpo.
            </div>
          )}
          {calc.some(r=>r.crudoTotal>0 && !r.pesado) && (
            <div style={{fontSize:10,color:G.textSec,marginTop:8}}>Los valores en dorado son estimados: cuando peses lo cocido quedan exactos (en verde).</div>
          )}
        </div>

        {caja("MACROS DE CADA PORCIÓN" + (objetivo ? " vs. TU OBJETIVO" : ""), (<>
          {barrasMacros(porTupper, objetivo)}
          {!objetivo && <div style={{fontSize:11,color:G.textSec}}>Configurá tus metas en ❄️ Winter Arc → METAS para comparar.</div>}
          {resumenDia(porTupper)}
          {faltanEnTabla.length > 0 && (
            <div style={{fontSize:11,color:"#C9724C",marginTop:8}}>⚠ No están en tu 📊 Tabla y no suman: {faltanEnTabla.join(", ")}.</div>
          )}
          <div style={{fontSize:10,color:G.textDim,marginTop:8,lineHeight:1.5}}>
            Se calcula sobre el peso crudo (cocinar cambia el agua, no los nutrientes). Orientativo: no reemplaza a un nutricionista.
          </div>
        </>))}

        {/* 4) GUARDAR */}
        {caja("4) GUARDAR LAS FUENTES", (<>
          <input value={nombreLote} onChange={e=>setNombreLote(e.target.value)} placeholder="Nombre (ej: Fuentes semana 14/12)"
            style={{...inp,marginBottom:8}}/>
          <label style={{display:"flex",alignItems:"center",gap:8,fontSize:12,color:G.text,marginBottom:10}}>
            <input type="checkbox" checked={descontar} onChange={e=>setDescontar(e.target.checked)} style={{width:18,height:18}}/>
            Descontar los ingredientes del 📦 Stock
          </label>
          <button onClick={guardarLote} disabled={guardando || !calc.some(r=>r.crudoTotal>0)}
            style={{width:"100%",padding:"14px",borderRadius:4,border:"none",background:G.gold,color:G.bg,
              fontSize:14,fontWeight:800,letterSpacing:1,cursor:"pointer",opacity:guardando?0.6:1}}>
            {guardando ? "GUARDANDO..." : `✓ LISTO: GUARDAR (${porcionesLote} PORCION${porcionesLote>1?"ES":""})`}
          </button>
          <div style={{fontSize:10,color:G.textDim,marginTop:6,textAlign:"center"}}>Aparecen en Nutrición del día: tocás "me serví una porción" cada vez que comés de las fuentes.</div>
        </>))}
      </>) : (<>
        {/* PLANIFICAR COMPRA */}
        <div style={{fontSize:11,color:G.textSec,marginBottom:10,lineHeight:1.5}}>
          Poné cuántos gramos <strong>cocidos</strong> querés servirte de cada fuente por comida (arranca con tu porción ideal). Te digo cuánto comprar en <strong>crudo</strong>.
          Si un componente es un mix, se respeta la proporción que cargaste en "Cocinar y repartir".
        </div>
        {componentes.map((c,ci) => {
          const p = compra[ci];
          return (
            <div key={c.id} style={{border:`1px solid ${G.goldMid}`,borderRadius:6,padding:"12px",background:G.surf,marginBottom:10}}>
              <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,marginBottom:8}}>
                <div style={{fontSize:14,fontWeight:700,color:G.gold}}>{c.nombre || `Componente ${ci+1}`}</div>
                <div style={{display:"flex",alignItems:"center",gap:4,width:130}}>
                  <input value={c.objetivo ?? ""} onChange={e=>updComp(ci, x=>({...x,objetivo:e.target.value}))} inputMode="decimal"
                    placeholder={String(p.objG||"")} style={{...inp,textAlign:"right"}}/>
                  <span style={{fontSize:10,color:G.textDim,whiteSpace:"nowrap"}}>g/porción</span>
                </div>
              </div>
              {p.items.map((it,k) => (
                <div key={k} style={{display:"flex",justifyContent:"space-between",fontSize:12,padding:"4px 0"}}>
                  <span style={{color:G.text}}>{it.nombre}</span>
                  <span style={{textAlign:"right"}}>
                    <strong style={{color:G.text}}>{it.g>=1000 ? `${fmt1(it.g/1000)} kg` : `${fmt(it.g)} g`}</strong>
                    <div style={{fontSize:10,color: it.falta > 0 ? "#C9724C" : "#7AB85A"}}>
                      {it.tengo==null ? "no figura en Stock" : it.falta > 0 ? `tenés ${fmt(it.tengo)} g · comprar ${fmt(it.falta)} g` : "✓ te alcanza el stock"}
                    </div>
                  </span>
                </div>
              ))}
              <div style={{fontSize:10,color:G.textDim,marginTop:4}}>
                {fmt(p.objG)} g × {N} = {fmt(p.objG*N)} g cocido ÷ factor ×{p.factor.toLocaleString("es-AR",{maximumFractionDigits:2})}{p.usaMiFactor?" (real)":" (típico)"} = {fmt(p.crudoNecesario)} g crudo
              </div>
            </div>
          );
        })}
        {caja("MACROS DE CADA PORCIÓN" + (objetivo ? " vs. TU OBJETIVO" : ""), (<>
          {barrasMacros(compraPorTupper, objetivo)}
          {resumenDia(compraPorTupper)}
        </>))}
        <button onClick={usarCantidadesCompra}
          style={{width:"100%",padding:"14px",borderRadius:4,border:"none",background:G.gold,color:G.bg,fontSize:13,fontWeight:800,cursor:"pointer"}}>
          USAR ESTAS CANTIDADES PARA COCINAR →
        </button>
      </>)}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// CALCULADORA DE OBJETIVO FIJO
// Al revés de Cocina/Recetas: acá el objetivo por tupper NO se toca (es fijo, ya
// calculado con déficit contemplado). Lo único que cambia es cuántos tuppers salen
// del total cargado. Cargás los ingredientes en su valor CRUDO TOTAL (lo que vas a
// cocinar), elegís en cuántos tuppers se reparte, y te dice si con eso cubrís el
// objetivo o cuánto de cada ingrediente te falta agregar — expresado por tupper,
// para que sepas exactamente cuánto sumar al dividir manualmente.
// ═══════════════════════════════════════════════════════════════════════════════
function VpCalculadoraObjetivo({ onBack }) {
  const [ingredientes, setIngredientes] = useState([{nombre:"",cantidad:"",unidad:"kg"}]);
  const [tuppers, setTuppers] = useState("2");
  const [objetivo, setObjetivo] = useState(VP_OBJETIVO_TUPPER_FIJO_DEFAULT);
  const [editandoObjetivo, setEditandoObjetivo] = useState(false);
  const [tablaLista, setTablaLista] = useState(!!vpTablaNutricionalCache);
  const [loading, setLoading] = useState(true);

  // Precarga tabla nutricional + estado guardado de la calculadora
  useEffect(() => {
    if (!vpTablaNutricionalCache) vpCargarTablaNutricional().then(()=>setTablaLista(true));
    else setTablaLista(true);
    if (!firebaseOk) { setLoading(false); return; }
    getDoc(doc(db, vpCalculadoraObjetivoPath())).then(snap => {
      if (snap.exists()) {
        const d = snap.data();
        if (d.ingredientes?.length) setIngredientes(d.ingredientes);
        if (d.tuppers) setTuppers(String(d.tuppers));
        if (d.objetivo) setObjetivo(d.objetivo);
      }
      setLoading(false);
    }).catch(()=>setLoading(false));
  }, []);

  // Persistencia liviana — se guarda solo, sin botón, cada vez que cambia algo
  useEffect(() => {
    if (loading || !firebaseOk) return;
    const t = setTimeout(() => {
      setDoc(doc(db, vpCalculadoraObjetivoPath()), { ingredientes, tuppers:parseInt(tuppers)||1, objetivo }).catch(()=>{});
    }, 600);
    return () => clearTimeout(t);
  }, [JSON.stringify(ingredientes), tuppers, JSON.stringify(objetivo), loading]);

  const tuppersNum = parseInt(tuppers) || 1;

  const totalCargado = !tablaLista ? { kcal:0,carbs:0,prot:0,grasas:0 } : ingredientes.reduce((acc, ing) => {
    if (!ing.nombre.trim() || !ing.cantidad) return acc;
    const cant = parseFloat(String(ing.cantidad).replace(",","."));
    if (isNaN(cant)) return acc;
    const calc = vpCalcularNutricionIngrediente(ing.nombre, cant, ing.unidad);
    if (!calc) return acc;
    return { kcal:acc.kcal+calc.kcal, carbs:acc.carbs+calc.carbs, prot:acc.prot+calc.prot, grasas:acc.grasas+calc.grasas };
  }, { kcal:0, carbs:0, prot:0, grasas:0 });

  const porTupper = {
    kcal:   totalCargado.kcal   / tuppersNum,
    carbs:  totalCargado.carbs  / tuppersNum,
    prot:   totalCargado.prot   / tuppersNum,
    grasas: totalCargado.grasas / tuppersNum,
  };
  const objetivoTotal = {
    kcal:   objetivo.kcal   * tuppersNum,
    carbs:  objetivo.carbs  * tuppersNum,
    prot:   objetivo.prot   * tuppersNum,
    grasas: objetivo.grasas * tuppersNum,
  };

  function actualizarIngrediente(i, campo, valor) {
    setIngredientes(ingredientes.map((ing,idx)=>idx===i?{...ing,[campo]:valor}:ing));
  }
  function agregarIngrediente() {
    setIngredientes([...ingredientes, {nombre:"",cantidad:"",unidad:"kg"}]);
  }
  function eliminarIngrediente(i) {
    setIngredientes(ingredientes.filter((_,idx)=>idx!==i));
  }

  // Ajusta el ingrediente i a la cantidad TOTAL necesaria para cubrir el objetivo total
  // (objetivo fijo × tuppers), descontando lo que ya aportan los demás ingredientes.
  function sugerirCantidad(i) {
    const ing = ingredientes[i];
    if (!ing.nombre.trim()) return;
    const sumaOtros = ingredientes.reduce((acc, o, idx) => {
      if (idx===i || !o.nombre.trim() || !o.cantidad) return acc;
      const cant = parseFloat(String(o.cantidad).replace(",","."));
      if (isNaN(cant)) return acc;
      const calc = vpCalcularNutricionIngrediente(o.nombre, cant, o.unidad);
      if (!calc) return acc;
      return { kcal:acc.kcal+calc.kcal, carbs:acc.carbs+calc.carbs, prot:acc.prot+calc.prot, grasas:acc.grasas+calc.grasas };
    }, { kcal:0, carbs:0, prot:0, grasas:0 });
    const restante = {
      kcal:   objetivoTotal.kcal   - sumaOtros.kcal,
      carbs:  objetivoTotal.carbs  - sumaOtros.carbs,
      prot:   objetivoTotal.prot   - sumaOtros.prot,
      grasas: objetivoTotal.grasas - sumaOtros.grasas,
    };
    const sugerido = vpCantidadSugeridaParaObjetivo(ing.nombre, ing.unidad, restante);
    if (!sugerido) return;
    actualizarIngrediente(i, "cantidad", sugerido.cantidad.toFixed(2));
  }

  // Gramos por tupper de un ingrediente — para el cartelito "→ Xg por tupper"
  function gramosPorTupper(ing) {
    if (!ing.cantidad) return null;
    const cant = parseFloat(String(ing.cantidad).replace(",","."));
    if (isNaN(cant)) return null;
    const gramosTotales = (ing.unidad==="kg"||ing.unidad==="lts") ? cant*1000 : cant*100;
    return gramosTotales / tuppersNum;
  }

  const fmt = n => n.toLocaleString("es-AR",{minimumFractionDigits:0,maximumFractionDigits:0});

  return (
    <div style={{minHeight:"100vh",background:G.bg,fontFamily:"system-ui,sans-serif",
      padding:"24px 16px 56px",maxWidth:430,margin:"0 auto"}}>
      <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:16}}>
        <button onClick={onBack} style={S.btn(false,false)}>← Nutrición</button>
      </div>
      <div style={{textAlign:"center",marginBottom:16}}>
        <div style={{fontSize:28,marginBottom:6}}>🎯</div>
        <div style={{fontSize:14,fontWeight:700,color:G.text,letterSpacing:1,fontFamily:"'Courier New',monospace"}}>
          CALCULADORA DE OBJETIVO
        </div>
        <div style={{fontSize:10,color:G.textDim,marginTop:4}}>
          Objetivo fijo por tupper · vos cargás lo crudo, elegís cuántos tuppers salen
        </div>
      </div>

      {/* Objetivo fijo por tupper */}
      <div style={{border:`1px solid ${G.gold}`,borderRadius:4,padding:"12px",background:G.surf,marginBottom:8}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
          <div style={{fontSize:9,color:G.gold,letterSpacing:2}}>OBJETIVO FIJO POR TUPPER</div>
          <button onClick={()=>setEditandoObjetivo(e=>!e)}
            style={{fontSize:9,color:G.textDim,background:"none",border:"none",cursor:"pointer",textDecoration:"underline"}}>
            {editandoObjetivo ? "listo" : "editar"}
          </button>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:4}}>
          {[["Kcal","kcal"],["Carb(g)","carbs"],["Prot(g)","prot"],["Gras(g)","grasas"]].map(([lbl,key])=>(
            <div key={key}>
              <div style={{fontSize:8,color:G.textDim,marginBottom:2}}>{lbl}</div>
              {editandoObjetivo ? (
                <input value={objetivo[key]} onChange={e=>setObjetivo({...objetivo,[key]:parseFloat(e.target.value)||0})}
                  type="text" inputMode="decimal" style={{...S.inp(false),textAlign:"center",fontSize:12}}/>
              ) : (
                <div style={{fontSize:14,fontWeight:700,color:G.gold,textAlign:"center"}}>{objetivo[key]}</div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Tuppers — el valor variable */}
      <div style={{border:`1px solid ${G.border}`,borderRadius:4,padding:"14px",background:G.surf,marginBottom:8}}>
        <div style={{fontSize:9,color:G.gold,letterSpacing:2,marginBottom:8}}>🍱 CUÁNTOS TUPPERS SALEN DE ESTO</div>
        <div style={{display:"flex",alignItems:"center",gap:10}}>
          <button onClick={()=>setTuppers(String(Math.max(1,tuppersNum-1)))}
            style={{width:36,height:36,borderRadius:3,background:G.surf2,border:`1px solid ${G.border}`,
              color:G.text,fontSize:18,cursor:"pointer"}}>−</button>
          <input value={tuppers} onChange={e=>setTuppers(e.target.value)}
            type="text" inputMode="numeric"
            style={{flex:1,fontSize:22,fontWeight:700,textAlign:"center",
              border:`1px solid ${G.border}`,borderRadius:3,padding:"8px",
              background:G.surf2,color:G.gold,outline:"none",fontFamily:"inherit"}}/>
          <button onClick={()=>setTuppers(String(tuppersNum+1))}
            style={{width:36,height:36,borderRadius:3,background:G.surf2,border:`1px solid ${G.border}`,
              color:G.text,fontSize:18,cursor:"pointer"}}>+</button>
        </div>
      </div>

      {/* Ingredientes crudos totales */}
      <div style={{border:`1px solid ${G.border}`,borderRadius:4,padding:"12px",background:G.surf,marginBottom:8}}>
        <div style={{fontSize:9,color:G.gold,letterSpacing:2,marginBottom:8}}>INGREDIENTES (VALOR CRUDO TOTAL)</div>
        {ingredientes.map((ing,i)=>{
          const gTupper = gramosPorTupper(ing);
          return (
            <div key={i} style={{marginBottom:8}}>
              <div style={{display:"flex",gap:4}}>
                <VpSelectorIngrediente value={ing.nombre} onChange={v=>actualizarIngrediente(i,"nombre",v)} />
                <input value={ing.cantidad} onChange={e=>actualizarIngrediente(i,"cantidad",e.target.value)}
                  placeholder="Cant." type="text" inputMode="decimal" style={{...S.inp(false),flex:1,textAlign:"center"}}/>
                <select value={ing.unidad} onChange={e=>actualizarIngrediente(i,"unidad",e.target.value)}
                  style={{...S.inp(false),flex:1,cursor:"pointer"}}>
                  {VP_UNIDADES.map(u=><option key={u.id} value={u.id}>{u.label}</option>)}
                </select>
                <button onClick={()=>sugerirCantidad(i)} title="Ajustar cantidad para cubrir el objetivo"
                  style={{background:G.goldDim,border:`1px solid ${G.goldMid}`,color:G.gold,fontSize:12,
                    borderRadius:3,cursor:"pointer",padding:"0 8px",flexShrink:0}}>
                  🎯
                </button>
                <button onClick={()=>eliminarIngrediente(i)}
                  style={{background:"none",border:"none",color:G.textDim,fontSize:16,cursor:"pointer",padding:"0 4px"}}>×</button>
              </div>
              {gTupper!=null && gTupper>0 && (
                <div style={{fontSize:9,color:G.textDim,marginTop:2,marginLeft:2}}>
                  → {fmt(gTupper)}g por tupper
                </div>
              )}
            </div>
          );
        })}
        <button onClick={agregarIngrediente}
          style={{fontSize:10,color:G.textSec,background:"none",border:`1px dashed ${G.border}`,
            borderRadius:3,padding:"6px 10px",cursor:"pointer"}}>
          + Agregar ingrediente
        </button>
      </div>

      {/* Comparación objetivo vs calculado, por tupper */}
      <div style={{border:`1px solid ${G.gold}44`,borderRadius:4,padding:"12px",marginBottom:14,background:G.surf2}}>
        <div style={{fontSize:9,color:G.gold,letterSpacing:1,marginBottom:8}}>POR TUPPER: OBJETIVO VS. LO CARGADO</div>
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:4}}>
          {[["Kcal",objetivo.kcal,porTupper.kcal],["Carb",objetivo.carbs,porTupper.carbs],
            ["Prot",objetivo.prot,porTupper.prot],["Gras",objetivo.grasas,porTupper.grasas]].map(([lbl,obj,calc])=>{
            const delta = calc - obj;
            const cerca = obj>0 && Math.abs(delta)/obj <= 0.05;
            const color = obj===0 ? G.textDim : cerca ? "#7AB85A" : delta<0 ? "#C9724C" : "#C9A84C";
            return (
              <div key={lbl} style={{textAlign:"center"}}>
                <div style={{fontSize:8,color:G.textDim}}>{lbl}</div>
                <div style={{fontSize:14,fontWeight:700,color}}>{fmt(calc)}</div>
                <div style={{fontSize:8,color:G.textDim}}>obj. {fmt(obj)}</div>
                <div style={{fontSize:9,fontWeight:600,color}}>{delta>0?"+":""}{fmt(delta)}</div>
              </div>
            );
          })}
        </div>
        {(porTupper.kcal < objetivo.kcal*0.95) && (
          <div style={{fontSize:10,color:"#C9724C",marginTop:8,lineHeight:1.5}}>
            ⚠️ Todavía no llega al objetivo. Usá el botón 🎯 en el ingrediente que quieras sumar
            (ej: el que aporte más proteína si falta proteína) — te va a decir la cantidad TOTAL
            a cargar, y abajo de cada uno ves cuánto es eso por tupper.
          </div>
        )}
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TABLA NUTRICIONAL — gestión completa: editar/agregar/eliminar manual,
// o cargar por foto/PDF de una tabla nutricional (la IA extrae todos los alimentos).
// Esto es la fuente de donde Recetas obtiene los valores para el auto-cálculo.
// ═══════════════════════════════════════════════════════════════════════════════
function VpTablaNutricional({ onBack }) {
  const [tabla, setTabla] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saveStatus, setSaveStatus] = useState("idle");
  const [busqueda, setBusqueda] = useState("");
  const [editandoId, setEditandoId] = useState(null);
  const [edCampos, setEdCampos] = useState({ nombre:"", prot:"", kcal:"", carbs:"", grasas:"" });
  const [mostrarAgregar, setMostrarAgregar] = useState(false);
  const [nuevoCampos, setNuevoCampos] = useState({ nombre:"", prot:"", kcal:"", carbs:"", grasas:"" });
  const [procesandoIA, setProcesandoIA] = useState(false);
  const [errorIA, setErrorIA] = useState("");
  const [resultadoIA, setResultadoIA] = useState("");
  const fileInputRef = useRef(null);
  const [procesandoExcel, setProcesandoExcel] = useState(false);
  const [errorExcel, setErrorExcel] = useState("");
  const [resultadoExcel, setResultadoExcel] = useState("");
  const excelInputRef = useRef(null);

  useEffect(() => {
    vpCargarTablaNutricional().then(t => { setTabla(t); setLoading(false); });
  }, []);

  async function persistir(nuevaTabla) {
    setTabla(nuevaTabla);
    setSaveStatus("saving");
    await vpGuardarTablaNutricional(nuevaTabla);
    setSaveStatus("saved");
    setTimeout(()=>setSaveStatus("idle"), 1500);
  }

  function iniciarEdicion(alimento) {
    setEditandoId(alimento.id);
    setEdCampos({
      nombre: alimento.nombre, prot: String(alimento.prot),
      kcal: String(alimento.kcal), carbs: String(alimento.carbs), grasas: String(alimento.grasas),
    });
  }

  function guardarEdicion() {
    const nombre = edCampos.nombre.trim();
    if (!nombre) return;
    const key = vpNormalizarNombre(nombre);
    // Si el nuevo nombre coincide con OTRO alimento ya existente (no el que estamos
    // editando), eliminamos ese otro para no terminar con dos filas iguales —
    // el dato editado ahora mismo es el que queda vigente.
    const otroConMismoNombre = tabla.find(a => a.id!==editandoId && vpNormalizarNombre(a.nombre)===key);
    let tablaActualizada = otroConMismoNombre ? tabla.filter(a=>a.id!==otroConMismoNombre.id) : tabla;
    persistir(tablaActualizada.map(a => a.id===editandoId ? {
      ...a, nombre,
      prot: parseFloat(edCampos.prot.replace(",","."))||0,
      kcal: parseFloat(edCampos.kcal.replace(",","."))||0,
      carbs: parseFloat(edCampos.carbs.replace(",","."))||0,
      grasas: parseFloat(edCampos.grasas.replace(",","."))||0,
    } : a));
    setEditandoId(null);
  }

  function eliminarAlimento(id) {
    persistir(tabla.filter(a=>a.id!==id));
  }

  function agregarManual() {
    const nombre = nuevoCampos.nombre.trim();
    if (!nombre) return;
    const nuevo = {
      nombre,
      prot: parseFloat(nuevoCampos.prot.replace(",","."))||0,
      kcal: parseFloat(nuevoCampos.kcal.replace(",","."))||0,
      carbs: parseFloat(nuevoCampos.carbs.replace(",","."))||0,
      grasas: parseFloat(nuevoCampos.grasas.replace(",","."))||0,
    };
    // Si ya existe un alimento con este nombre, lo reemplaza (no genera duplicado).
    const { tabla: tablaActualizada } = vpFusionarAlimentos(tabla, [nuevo]);
    persistir(tablaActualizada);
    setNuevoCampos({ nombre:"", prot:"", kcal:"", carbs:"", grasas:"" });
    setMostrarAgregar(false);
  }

  // Carga por foto/PDF — la IA extrae TODOS los alimentos de la tabla en la imagen
  // y los agrega (o actualiza si el nombre ya existe) a la base nutricional.
  async function procesarArchivoIA(file) {
    setProcesandoIA(true); setErrorIA(""); setResultadoIA("");
    try {
      const base64 = await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(r.result.split(",")[1]);
        r.onerror = () => rej(new Error("No se pudo leer el archivo"));
        r.readAsDataURL(file);
      });
      const esPdf = file.type === "application/pdf";
      const mediaType = file.type || (esPdf ? "application/pdf" : "image/jpeg");
      const contentBlock = esPdf
        ? { type:"document", source:{ type:"base64", media_type:mediaType, data:base64 } }
        : { type:"image", source:{ type:"base64", media_type:mediaType, data:base64 } };

      const response = await fetch("/api/wearbody-import", {
        method:"POST",
        headers:await vpIaHeaders(),
        body: JSON.stringify({
          model:"claude-sonnet-4-6",
          max_tokens:4000,
          messages:[{
            role:"user",
            content:[
              contentBlock,
              { type:"text", text:
                "Esta imagen o documento contiene una o más tablas de información nutricional o composición " +
                "de alimentos. Extraé TODOS los alimentos/filas de datos que encuentres (ignorá encabezados, " +
                "notas al pie, y filas que sean solo categorías sin valores numéricos). " +
                "Para cada alimento necesito: nombre, y sus valores nutricionales normalizados a cada 100g. " +
                "Si la tabla tiene variantes (ej: 'con piel' / 'sin piel', o distintos cortes), generá una fila " +
                "separada por cada variante, usando un nombre descriptivo que las distinga " +
                "(ej: 'Pechuga de pollo sin piel', 'Pechuga de pollo con piel'). " +
                "Si un dato no está disponible o no aplica, usá 0. " +
                "Convertí cualquier valor que no esté en base 100g a base 100g. " +
                "Necesito estos 4 campos por alimento: prot (proteína en g), kcal (calorías), " +
                "carbs (carbohidratos en g), grasas (grasa en g). " +
                "Respondé ÚNICAMENTE con un JSON válido, sin texto adicional antes ni después, sin markdown, " +
                "con esta forma exacta: " +
                '{"alimentos":[{"nombre":"...","prot":0,"kcal":0,"carbs":0,"grasas":0}]}'
              }
            ]
          }]
        })
      });

      if (!response.ok) {
        let detalle = `HTTP ${response.status}`;
        try { const errBody = await response.json(); detalle = errBody?.error?.message || detalle; } catch(_){}
        throw new Error(`La API respondió con error: ${detalle}`);
      }

      const data = await response.json();

      if (data?.error) {
        throw new Error(data.error.message || "La API devolvió un error");
      }

      const textBlock = (data.content||[]).find(c=>c.type==="text");
      if (!textBlock || !textBlock.text) {
        throw new Error("La respuesta no contenía texto interpretable");
      }

      // El JSON puede venir envuelto en markdown o con texto alrededor a pesar de la instrucción.
      // Buscamos el primer '{' y el último '}' para extraer solo el bloque JSON.
      let textoLimpio = textBlock.text.replace(/```json|```/g,"").trim();
      const inicio = textoLimpio.indexOf("{");
      const fin = textoLimpio.lastIndexOf("}");
      if (inicio === -1 || fin === -1 || fin <= inicio) {
        throw new Error("La IA no devolvió un JSON reconocible");
      }
      textoLimpio = textoLimpio.slice(inicio, fin+1);

      let parsed;
      try {
        parsed = JSON.parse(textoLimpio);
      } catch(parseErr) {
        throw new Error("El JSON devuelto no es válido: " + parseErr.message);
      }

      const nuevosAlimentos = parsed.alimentos || [];
      if (nuevosAlimentos.length === 0) {
        throw new Error("No se reconoció ningún alimento en la tabla. Probá una foto más clara o con mejor encuadre.");
      }

      // Fusión con la tabla existente: si el nombre ya existe, los datos nuevos
      // reemplazan a los viejos (no se duplican alimentos).
      const { tabla: tablaActualizada, agregados, actualizados } = vpFusionarAlimentos(tabla, nuevosAlimentos);

      await persistir(tablaActualizada);
      setResultadoIA(`✓ ${agregados} alimentos agregados · ${actualizados} actualizados`);
    } catch(e) {
      setErrorIA(vpMensajeErrorIA(e));
    } finally {
      setProcesandoIA(false);
    }
  }

  function handleArchivo(e) {
    const file = e.target.files?.[0];
    if (file) procesarArchivoIA(file);
  }

  // Carga por Excel — se procesa 100% en el navegador con SheetJS, sin llamar
  // a ningún servidor externo. No tiene el problema de CORS que tiene la IA
  // cuando la app corre fuera de claude.ai (ej: en Vercel).
  async function procesarExcel(file) {
    setProcesandoExcel(true); setErrorExcel(""); setResultadoExcel("");
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type:"array" });
      const alimentosNuevos = vpParsearExcelNutricional(workbook);

      if (alimentosNuevos.length === 0) {
        throw new Error("No se reconoció ninguna fila de alimentos. Verificá que el Excel tenga columnas como 'Alimento', 'Proteína', 'Calorías', 'Carbohidratos', 'Grasa'.");
      }

      const { tabla: tablaActualizada, agregados, actualizados } = vpFusionarAlimentos(tabla, alimentosNuevos);
      await persistir(tablaActualizada);
      setResultadoExcel(`✓ ${agregados} alimentos agregados · ${actualizados} actualizados (la carga más reciente reemplaza a la anterior)`);
    } catch(e) {
      setErrorExcel(`No se pudo leer el Excel: ${e.message || "error desconocido"}.`);
    } finally {
      setProcesandoExcel(false);
    }
  }

  function handleArchivoExcel(e) {
    const file = e.target.files?.[0];
    if (file) procesarExcel(file);
  }

  const tablaFiltrada = busqueda.trim()
    ? tabla.filter(a => vpNormalizarNombre(a.nombre).includes(vpNormalizarNombre(busqueda)))
    : tabla;
  const fmt = n => n.toLocaleString("es-AR",{minimumFractionDigits:0,maximumFractionDigits:2});

  return (
    <div style={{minHeight:"100vh",background:G.bg,fontFamily:"system-ui,sans-serif",
      padding:"24px 16px 56px",maxWidth:430,margin:"0 auto"}}>

      <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:16}}>
        <button onClick={onBack} style={S.btn(false,false)}>← Nutrición</button>
        <div style={{flex:1,textAlign:"right"}}>
          <span style={{fontSize:10,padding:"5px 8px",borderRadius:3,letterSpacing:.5,
            background:saveStatus==="saving"?G.goldDim:saveStatus==="saved"?G.okBg:G.surf2,
            color:saveStatus==="saving"?G.gold:saveStatus==="saved"?"#7AB85A":G.textDim,
            border:`1px solid ${G.border}`}}>
            {saveStatus==="saving"?"GUARDANDO…":saveStatus==="saved"?"✓ GUARDADO":"AUTO"}
          </span>
        </div>
      </div>

      <div style={{textAlign:"center",marginBottom:16}}>
        <div style={{fontSize:28,marginBottom:6}}>📊</div>
        <div style={{fontSize:14,fontWeight:700,color:G.text,letterSpacing:1,fontFamily:"'Courier New',monospace"}}>
          TABLA NUTRICIONAL
        </div>
        <div style={{fontSize:10,color:G.textDim,marginTop:4}}>
          Valores por cada 100g en crudo · {tabla.length} alimentos · usada para auto-calcular Recetas
        </div>
      </div>

      {/* Carga por Excel — recomendada, funciona siempre */}
      <div style={{border:`1px solid ${G.goldMid}`,borderRadius:4,padding:"14px",marginBottom:10,textAlign:"center"}}>
        <input ref={excelInputRef} type="file" accept=".xlsx,.xls,.csv" onChange={handleArchivoExcel} style={{display:"none"}}/>
        <button onClick={()=>excelInputRef.current?.click()} disabled={procesandoExcel}
          style={{padding:"10px 16px",borderRadius:3,background:procesandoExcel?G.surf2:G.gold,
            border:"none",color:G.bg,fontSize:11,fontWeight:700,
            cursor:procesandoExcel?"default":"pointer"}}>
          {procesandoExcel ? "LEYENDO EXCEL…" : "📊 SUBIR EXCEL (.XLSX) DE TABLA NUTRICIONAL"}
        </button>
        {resultadoExcel && <div style={{fontSize:10,color:"#7AB85A",marginTop:8}}>{resultadoExcel}</div>}
        {errorExcel && <div style={{fontSize:10,color:"#C9724C",marginTop:8}}>{errorExcel}</div>}
        <div style={{fontSize:9,color:G.textDim,marginTop:8}}>
          Se procesa en tu navegador, sin depender de la IA · columnas: Alimento, Proteína, Calorías, Carbohidratos, Grasa
        </div>
      </div>

      {/* Carga por foto/PDF (requiere correr dentro de claude.ai) */}
      <div style={{border:`1px dashed ${G.border}`,borderRadius:4,padding:"14px",marginBottom:14,textAlign:"center"}}>
        <input ref={fileInputRef} type="file" accept="image/*,application/pdf" onChange={handleArchivo} style={{display:"none"}}/>
        <button onClick={()=>fileInputRef.current?.click()} disabled={procesandoIA}
          style={{padding:"10px 16px",borderRadius:3,background:procesandoIA?G.surf2:G.goldDim,
            border:`1px solid ${G.goldMid}`,color:G.gold,fontSize:11,fontWeight:600,
            cursor:procesandoIA?"default":"pointer"}}>
          {procesandoIA ? "ANALIZANDO TABLA…" : "📷 SUBIR FOTO O PDF DE UNA TABLA NUTRICIONAL"}
        </button>
        {resultadoIA && <div style={{fontSize:10,color:"#7AB85A",marginTop:8}}>{resultadoIA}</div>}
        {errorIA && <div style={{fontSize:10,color:"#C9724C",marginTop:8}}>{errorIA}</div>}
        <div style={{fontSize:9,color:G.textDim,marginTop:8}}>
          La IA extrae todos los alimentos de la foto y los suma a tu base
        </div>
      </div>

      {/* Buscador */}
      <input value={busqueda} onChange={e=>setBusqueda(e.target.value)}
        placeholder="Buscar alimento..." style={{...S.inp(false),marginBottom:10}}/>

      {/* Agregar manual */}
      {!mostrarAgregar ? (
        <button onClick={()=>setMostrarAgregar(true)}
          style={{width:"100%",padding:"10px",marginBottom:14,borderRadius:3,
            border:`1px dashed ${G.border}`,background:"transparent",
            color:G.textSec,fontSize:11,cursor:"pointer"}}>
          + Agregar alimento manual
        </button>
      ) : (
        <div style={{border:`1px solid ${G.gold}`,borderRadius:4,padding:"12px",marginBottom:14,background:G.surf}}>
          <div style={{fontSize:9,color:G.gold,letterSpacing:2,marginBottom:8}}>NUEVO ALIMENTO (POR 100G CRUDO)</div>
          <input value={nuevoCampos.nombre} onChange={e=>setNuevoCampos(p=>({...p,nombre:e.target.value}))}
            placeholder="Nombre del alimento" style={{...S.inp(false),marginBottom:6}}/>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6,marginBottom:8}}>
            {[["prot","Proteína (g)"],["kcal","Calorías"],["carbs","Carbohidratos (g)"],["grasas","Grasas (g)"]].map(([k,lbl])=>(
              <div key={k}>
                <div style={{fontSize:9,color:G.textDim,marginBottom:3}}>{lbl.toUpperCase()}</div>
                <input value={nuevoCampos[k]} onChange={e=>setNuevoCampos(p=>({...p,[k]:e.target.value}))}
                  type="text" inputMode="decimal" style={{...S.inp(false),textAlign:"center"}}/>
              </div>
            ))}
          </div>
          <div style={{display:"flex",gap:6}}>
            <button onClick={agregarManual}
              style={{flex:1,padding:"8px",borderRadius:3,background:G.gold,border:"none",
                color:G.bg,fontSize:11,fontWeight:700,cursor:"pointer"}}>GUARDAR</button>
            <button onClick={()=>setMostrarAgregar(false)}
              style={{flex:1,padding:"8px",borderRadius:3,background:G.surf2,
                border:`1px solid ${G.border}`,color:G.textSec,fontSize:11,cursor:"pointer"}}>CANCELAR</button>
          </div>
        </div>
      )}

      {loading ? (
        <div style={{textAlign:"center",color:G.textDim,fontSize:11,padding:20,letterSpacing:1,
          fontFamily:"'Courier New',monospace"}}>CARGANDO TABLA...</div>
      ) : tablaFiltrada.length===0 ? (
        <div style={{textAlign:"center",color:G.textDim,fontSize:12,padding:30}}>
          {busqueda ? "Sin resultados para esa búsqueda." : "Tabla vacía."}
        </div>
      ) : (
        tablaFiltrada.sort((a,b)=>a.nombre.localeCompare(b.nombre)).map(al => (
          <div key={al.id} style={{border:`1px solid ${G.border}`,borderRadius:4,
            padding:"10px 12px",background:G.surf,marginBottom:5}}>
            {editandoId===al.id ? (
              <>
                <input value={edCampos.nombre} onChange={e=>setEdCampos(p=>({...p,nombre:e.target.value}))}
                  style={{...S.inp(false),marginBottom:6,fontSize:13}}/>
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:4,marginBottom:8}}>
                  {[["prot","Prot"],["kcal","Kcal"],["carbs","Carb"],["grasas","Gras"]].map(([k,lbl])=>(
                    <div key={k}>
                      <div style={{fontSize:8,color:G.textDim,marginBottom:2}}>{lbl}</div>
                      <input value={edCampos[k]} onChange={e=>setEdCampos(p=>({...p,[k]:e.target.value}))}
                        type="text" inputMode="decimal"
                        style={{...S.inp(false),textAlign:"center",fontSize:11,padding:"5px"}}/>
                    </div>
                  ))}
                </div>
                <div style={{display:"flex",gap:6}}>
                  <button onClick={guardarEdicion}
                    style={{flex:1,padding:"6px",borderRadius:3,background:G.gold,border:"none",
                      color:G.bg,fontSize:10,fontWeight:700,cursor:"pointer"}}>GUARDAR</button>
                  <button onClick={()=>setEditandoId(null)}
                    style={{flex:1,padding:"6px",borderRadius:3,background:G.surf2,
                      border:`1px solid ${G.border}`,color:G.textSec,fontSize:10,cursor:"pointer"}}>CANCELAR</button>
                </div>
              </>
            ) : (
              <div style={{display:"flex",alignItems:"center",gap:8}}>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontSize:12,color:G.text,marginBottom:3}}>{al.nombre}</div>
                  <div style={{display:"flex",gap:8,fontSize:9,color:G.textDim}}>
                    <span>{fmt(al.prot)}g prot</span>
                    <span>{fmt(al.kcal)} kcal</span>
                    <span>{fmt(al.carbs)}g carb</span>
                    <span>{fmt(al.grasas)}g gras</span>
                  </div>
                </div>
                <button onClick={()=>iniciarEdicion(al)}
                  style={{background:"none",border:"none",color:G.textDim,fontSize:13,cursor:"pointer",padding:"0 2px"}}>✎</button>
                <button onClick={()=>eliminarAlimento(al.id)}
                  style={{background:"none",border:"none",color:G.textDim,fontSize:15,cursor:"pointer",padding:"0 2px"}}>×</button>
              </div>
            )}
          </div>
        ))
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// PANTALLA DE SELECCIÓN — 5 PILARES
// ═══════════════════════════════════════════════════════════════════════════════
function VpSelector({ onSelect, onSelectHoy, onSelectCompras, onSelectLogros, onSelectPlan, onSelectFijos, onSelectFinanzas, onSelectPreparar, onAccionAviso }) {
  const [codigo, setCodigo] = useState("");
  const [err, setErr]       = useState("");
  const [scores, setScores] = useState({});
  const [rachas, setRachas] = useState({});
  const [mesActual]         = useState(() => hoyVp().mesId);
  const CODIGOS = { FE:"fe", TRADING:"trading", HOGAR:"hogar", FIT:"fitness", NUTR:"nutricion", VISION:"vision" };

  useEffect(() => {
    if (!firebaseOk) return;
    Promise.all(
      [0,1,2,3].flatMap(wi =>
        DIAS.map((_, di) =>
          getDoc(doc(db, vpDayPath(mesActual, wi, di))).then(snap => ({
            pilares: snap.exists() ? snap.data().pilares || {} : null
          }))
        )
      )
    ).then(results => {
      const st = {};
      VP_PILARES.forEach(p => { st[p.id] = { logrado:0, total:0, dias:0 }; });
      results.forEach(({ pilares }) => {
        if (!pilares) return;
        VP_PILARES.forEach(p => {
          const h = pilares[p.id]?.habitos || {};
          const comp = p.habitos.filter(hab => h[hab.id]).length;
          if (comp > 0 || Object.keys(h).length > 0) {
            st[p.id].logrado += comp;
            st[p.id].total   += p.habitos.length;
            st[p.id].dias++;
          }
        });
      });
      const final = {};
      VP_PILARES.forEach(p => {
        const s = st[p.id];
        final[p.id] = {
          pct: s.total > 0 ? Math.round((s.logrado/s.total)*100) : 0,
          diasCon: s.dias, logrado: s.logrado, total: s.total,
        };
      });
      setScores(final);
    });

    // Calcular racha real de días consecutivos por pilar
    Promise.all(VP_PILARES.map(p => calcularRacha(p.id).then(r => ({ id: p.id, r }))))
      .then(results => {
        const rmap = {};
        results.forEach(({ id, r }) => { rmap[id] = r; });
        setRachas(rmap);
      });
  }, [mesActual]);

  function entrar() {
    const k = codigo.toUpperCase().trim();
    if (CODIGOS[k]) { onSelect(CODIGOS[k]); setErr(""); }
    else setErr("Código no válido · FE · TRADING · HOGAR · FIT · NUTR · VISION");
  }

  const DESC = {
    fe:"Jarvis Wake Up · Salmos 119:97 · Intención del día",
    trading:"Cuenta de fondeo EUR/DOL · Registro de operaciones",
    hogar:"Orden, limpieza y preparación del entorno",
    fitness:"CrossFit · WOD · Fuerza · Peso corporal",
    nutricion:"2 Tuppers + Desayuno · Macros · Cocina · Stock",
    vision:'"El Loco" · Acción diaria · Tapas 2',
  };

  const ranking = [...VP_PILARES]
    .map(p => ({ ...p, pct: scores[p.id]?.pct || 0 }))
    .sort((a,b) => b.pct - a.pct);

  return (
    <div style={{minHeight:"100vh",background:G.bg,fontFamily:"'Courier New',monospace",
      padding:"28px 16px 56px",maxWidth:430,margin:"0 auto",position:"relative",overflow:"hidden"}}>

      {/* Grid de fondo */}
      <div style={{position:"fixed",inset:0,opacity:.04,pointerEvents:"none",
        backgroundImage:`linear-gradient(${G.gold} 1px,transparent 1px),linear-gradient(90deg,${G.gold} 1px,transparent 1px)`,
        backgroundSize:"36px 36px"}}/>

      {/* Header */}
      <div style={{textAlign:"center",marginBottom:20,position:"relative"}}>
        <div style={{width:1,height:36,background:`linear-gradient(to bottom,transparent,${G.gold})`,margin:"0 auto 12px"}}/>
        <div style={{fontSize:11,color:G.gold,letterSpacing:5,marginBottom:4}}>UN NUEVO COMIENZO</div>
        <div style={{fontSize:18,fontWeight:700,color:G.text,letterSpacing:2,marginBottom:2}}>
          TAPAS 2
        </div>
        <div style={{fontSize:9,color:G.textDim,letterSpacing:3}}>14.06.2026 · SISTEMA ACTIVO</div>
        <div style={{width:1,height:20,background:`linear-gradient(to bottom,${G.gold},transparent)`,margin:"12px auto 0"}}/>
      </div>

      {onAccionAviso && <VpAvisosPanel onAccion={onAccionAviso}/>}

      {/* Botón HOY — acceso directo al día actual sin navegar mes/semana */}
      <div style={{display:"flex",gap:6,marginBottom:20}}>
        {onSelectPlan && (
          <button onClick={onSelectPlan}
            style={{
              flex:1.4, padding:"12px 6px",
              background:G.gold, border:`1px solid ${G.gold}`,
              borderRadius:4, color:G.bg, fontSize:10, letterSpacing:1,
              fontFamily:"'Courier New',monospace", fontWeight:700,
              cursor:"pointer", touchAction:"manipulation",
              WebkitTapHighlightColor:"transparent",
            }}>
            ❄️ WINTER ARC
          </button>
        )}
        {onSelectHoy && (
          <button onClick={onSelectHoy}
            style={{
              flex:1, padding:"12px 6px",
              background:G.goldDim, border:`1px solid ${G.goldMid}`,
              borderRadius:4, color:G.gold, fontSize:10, letterSpacing:1,
              fontFamily:"'Courier New',monospace", fontWeight:700,
              cursor:"pointer", touchAction:"manipulation",
              WebkitTapHighlightColor:"transparent",
            }}>
            ⚡ HOY
          </button>
        )}
        {onSelectCompras && (
          <button onClick={onSelectCompras}
            style={{
              flex:1, padding:"12px 6px",
              background:G.surf, border:`1px solid ${G.border}`,
              borderRadius:4, color:G.textSec, fontSize:10, letterSpacing:1,
              fontFamily:"'Courier New',monospace", fontWeight:700,
              cursor:"pointer", touchAction:"manipulation",
              WebkitTapHighlightColor:"transparent",
            }}>
            🛒 COMPRAS
          </button>
        )}
        {onSelectLogros && (
          <button onClick={onSelectLogros}
            style={{
              flex:1, padding:"12px 6px",
              background:G.surf, border:`1px solid ${G.border}`,
              borderRadius:4, color:G.textSec, fontSize:10, letterSpacing:1,
              fontFamily:"'Courier New',monospace", fontWeight:700,
              cursor:"pointer", touchAction:"manipulation",
              WebkitTapHighlightColor:"transparent",
            }}>
            🏆 TROFEOS
          </button>
        )}
      </div>

      {onSelectPreparar && (
        <button onClick={onSelectPreparar}
          style={{width:"100%",padding:"12px 6px",marginTop:-12,marginBottom:20,background:G.surf,border:`1px solid ${G.goldMid}`,
            borderRadius:4,color:G.gold,fontSize:10,letterSpacing:1,fontFamily:"'Courier New',monospace",fontWeight:700,
            cursor:"pointer",touchAction:"manipulation",WebkitTapHighlightColor:"transparent"}}>
          🍱 COCINA Y PORCIONES
        </button>
      )}

      {/* Gastos fijos del hogar — acceso + alerta de los días 5 */}
      {onSelectFijos && <GfTarjetaSelector onAbrir={onSelectFijos}/>}
      {onSelectFinanzas && <FinTarjetaSelector onAbrir={onSelectFinanzas}/>}

      {/* Pilares */}
      {VP_PILARES.map(p => {
        const sc = scores[p.id];
        const pct = sc?.pct || 0;
        const cod = p.id==="fitness"?"FIT":p.id==="nutricion"?"NUTR":p.id.toUpperCase();
        const pctColor = pct===0?G.textDim:pct<50?"#C9724C":pct<80?G.gold:G.ok;
        const racha = rachas[p.id] || 0;
        return (
          <div key={p.id} onClick={() => onSelect(p.id)}
            style={{borderRadius:4,marginBottom:6,cursor:"pointer",overflow:"hidden",
              border:`1px solid ${p.color.border}33`,background:p.color.bg,
              transition:"border-color .15s,transform .1s"}}
            onMouseOver={e=>{e.currentTarget.style.borderColor=p.color.border;e.currentTarget.style.transform="translateX(2px)";}}
            onMouseOut={e=>{e.currentTarget.style.borderColor=`${p.color.border}33`;e.currentTarget.style.transform="none";}}>

            <div style={{display:"flex",alignItems:"center",gap:12,padding:"12px 14px 6px"}}>
              {/* Icono con vela de racha */}
              <div style={{position:"relative",flexShrink:0}}>
                <div style={{width:34,height:34,borderRadius:3,display:"flex",
                  alignItems:"center",justifyContent:"center",fontSize:18,
                  border:`1px solid ${p.color.border}44`,background:`${p.color.border}11`}}>
                  {p.color.emoji}
                </div>
                {racha > 0 && (
                  <div title={`${racha} días consecutivos`}
                    style={{position:"absolute",bottom:-6,right:-6,
                      width:18,height:18,borderRadius:"50%",
                      background:G.bg,border:`1px solid ${G.goldMid}`,
                      display:"flex",alignItems:"center",justifyContent:"center",
                      boxShadow:`0 0 ${4+Math.min(8,racha)}px ${G.gold}`}}>
                    <span style={{fontSize:9}}>🔥</span>
                  </div>
                )}
              </div>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontSize:12,fontWeight:600,color:p.color.text,letterSpacing:1,marginBottom:2}}>
                  {p.label.toUpperCase()}
                </div>
                <div style={{fontSize:10,color:G.textSec,fontFamily:"system-ui,sans-serif"}}>{DESC[p.id]}</div>
              </div>
              <div style={{display:"flex",flexDirection:"column",alignItems:"flex-end",gap:3,flexShrink:0}}>
                <div style={{fontSize:9,color:p.color.text,border:`1px solid ${p.color.border}55`,
                  borderRadius:2,padding:"1px 6px",letterSpacing:2,fontWeight:700}}>{cod}</div>
                <div style={{fontSize:15,fontWeight:700,color:pctColor,fontFamily:"system-ui,sans-serif"}}>
                  {sc?`${pct}%`:"—"}
                </div>
              </div>
            </div>

            {/* Barra */}
            <div style={{margin:"0 14px 6px"}}>
              <div style={{height:2,background:"#ffffff08",borderRadius:1,overflow:"hidden"}}>
                <div style={{height:2,width:`${pct}%`,background:p.color.dot,
                  borderRadius:1,transition:"width .6s ease",
                  boxShadow:`0 0 6px ${p.color.dot}`}}/>
              </div>
            </div>

            {/* Stats */}
            <div style={{display:"flex",gap:12,padding:"2px 14px 10px",fontFamily:"system-ui,sans-serif"}}>
              <div style={{fontSize:10,color:G.textDim}}>
                <span style={{color:pctColor,fontWeight:600}}>{sc?.logrado||0}</span>
                <span>/{sc?.total||0} hábitos</span>
              </div>
              {racha>0&&(
                <div style={{fontSize:10,color:G.textDim}}>
                  <span style={{color:G.gold,fontWeight:600}}>🔥 {racha}</span>
                  <span> {racha===1?"día":"días"} seguidos</span>
                </div>
              )}
              {sc?.diasCon>0&&(
                <div style={{fontSize:10,color:G.textDim}}>
                  <span style={{color:p.color.text,fontWeight:600}}>{sc.diasCon}</span>
                  <span> días</span>
                </div>
              )}
            </div>
          </div>
        );
      })}

      {/* Ranking */}
      {Object.keys(scores).length > 0 && (
        <div style={{border:`1px solid ${G.border}`,borderRadius:4,background:G.surf,
          padding:"14px",marginTop:10,marginBottom:14}}>
          <div style={{fontSize:9,color:G.gold,letterSpacing:3,marginBottom:10}}>
            RANKING · {mesActual.replace("_"," ").toUpperCase()}
          </div>
          {ranking.map((p, i) => {
            const pct = p.pct;
            const medal = i===0?"I":i===1?"II":i===2?"III":i===3?"IV":"V";
            const pctColor = pct===0?G.textDim:pct<50?"#C9724C":pct<80?G.gold:G.ok;
            return (
              <div key={p.id} onClick={() => onSelect(p.id)}
                style={{display:"flex",alignItems:"center",gap:8,padding:"7px 8px",
                  borderRadius:3,marginBottom:3,cursor:"pointer",
                  border:`1px solid ${p.color.border}22`,background:p.color.bg,
                  fontFamily:"system-ui,sans-serif"}}>
                <span style={{fontSize:9,color:G.textDim,width:18,textAlign:"center",
                  fontFamily:"'Courier New',monospace",letterSpacing:1}}>{medal}</span>
                <span style={{fontSize:14}}>{p.color.emoji}</span>
                <span style={{flex:1,fontSize:11,color:G.textSec}}>{p.label}</span>
                <div style={{width:48,height:3,background:"#ffffff08",borderRadius:1,overflow:"hidden"}}>
                  <div style={{height:3,width:`${pct}%`,background:p.color.dot,borderRadius:1}}/>
                </div>
                <span style={{fontSize:11,fontWeight:600,color:pctColor,minWidth:30,textAlign:"right"}}>
                  {pct}%
                </span>
              </div>
            );
          })}
        </div>
      )}

      {/* Código */}
      <div style={{marginTop:8}}>
        <div style={{fontSize:9,color:G.textDim,marginBottom:8,textAlign:"center",letterSpacing:2}}>
          O INGRESÁ EL CÓDIGO
        </div>
        <div style={{display:"flex",gap:6}}>
          <input value={codigo} onChange={e=>setCodigo(e.target.value.toUpperCase())}
            onKeyDown={e=>e.key==="Enter"&&entrar()}
            placeholder="FE · TRADING · HOGAR · FIT · NUTR · VISION"
            style={{...S.inp(false),letterSpacing:2,fontSize:12}}/>
          <button onClick={entrar}
            style={{padding:"8px 16px",borderRadius:3,background:G.gold,
              border:"none",color:G.bg,fontSize:13,cursor:"pointer",fontWeight:700,
              fontFamily:"'Courier New',monospace"}}>
            →
          </button>
        </div>
        {err&&<div style={{fontSize:10,color:"#C9724C",marginTop:6,textAlign:"center",letterSpacing:1}}>{err}</div>}
      </div>
      <div style={{textAlign:"center",marginTop:24}}>
        <button onClick={() => auth && signOut(auth)}
          style={{background:"none",border:"none",color:G.textSec,fontSize:11,letterSpacing:1,cursor:"pointer",textDecoration:"underline"}}>
          Cerrar sesión
        </button>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// REGISTRO DE EJERCICIO — carga marca, detecta PR automático, permite marcar manual
// ═══════════════════════════════════════════════════════════════════════════════
function VpRegistroEjercicio({ baseEjercicios, onLogroNuevo, ejercicioIdControlado, onEjercicioIdChange }) {
  const [ejercicioIdInterno, setEjercicioIdInterno] = useState(baseEjercicios[0]?.id || "");
  const ejercicioId    = ejercicioIdControlado ?? ejercicioIdInterno;
  const setEjercicioId = onEjercicioIdChange   ?? setEjercicioIdInterno;
  const [reps, setReps]     = useState("");
  const [kg, setKg]         = useState("");
  const [rondas, setRondas] = useState("");
  const [tiempo, setTiempo] = useState(""); // "MM:SS"
  const [notaLibre, setNotaLibre] = useState("");
  const [forzarLogro, setForzarLogro] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [ultimoResultado, setUltimoResultado] = useState(null); // {esPR, trofeo}
  // Peso por ronda/serie — opcional, para EMOMs o WODs donde el peso cambia entre rondas
  const [series, setSeries] = useState([]); // [{ id, ronda, peso }]

  const ejercicio = baseEjercicios.find(e => e.id === ejercicioId);

  function agregarSerie() {
    setSeries(s => [...s, { id:`${Date.now()}_${Math.random().toString(36).slice(2,5)}`,
      ronda:String(s.length+1), peso:"" }]);
  }
  function actualizarSerie(id, patch) {
    setSeries(s => s.map(x => x.id===id ? {...x, ...patch} : x));
  }
  function quitarSerie(id) {
    setSeries(s => s.filter(x => x.id!==id));
  }

  async function registrar() {
    if (!ejercicio) return;
    setGuardando(true);
    const path = vpEjercicioPath(ejercicioId);

    let historial = [];
    if (firebaseOk) {
      try {
        const snap = await getDoc(doc(db, path));
        historial = snap.exists() ? snap.data().marcas || [] : [];
      } catch(e) {}
    }

    // Determinar valor relevante según unidad del ejercicio
    const esTiempo = ejercicio.unidad === "tiempo";
    const esAmrap  = ejercicio.unidad === "amrap";
    const seriesValidas = series
      .map(s => ({ ronda: s.ronda, peso: s.peso ? parseFloat(String(s.peso).replace(",",".")) : null }))
      .filter(s => s.peso != null && !isNaN(s.peso));
    const pesoMaxSeries = seriesValidas.length
      ? Math.max(...seriesValidas.map(s => s.peso)) : null;
    const kgManual = kg ? parseFloat(kg.replace(",",".")) : null;
    const valorPeso   = pesoMaxSeries != null
      ? Math.max(pesoMaxSeries, kgManual ?? -Infinity)
      : kgManual;
    const valorReps   = reps ? parseInt(reps) : null;
    const valorRondas = rondas ? parseInt(rondas) : null;
    const valorTiempoSeg = vpTiempoASegundos(tiempo);

    // Mejores marcas anteriores por tipo
    const mejorPesoAnt   = historial.filter(h=>h.kg!=null).reduce((m,h)=>Math.max(m??-Infinity,h.kg),null);
    const mejorRepsAnt   = historial.filter(h=>h.reps!=null).reduce((m,h)=>Math.max(m??-Infinity,h.reps),null);
    const mejorRondasAnt = historial.filter(h=>h.rondas!=null).reduce((m,h)=>Math.max(m??-Infinity,h.rondas),null);
    const mejorTiempoAnt = historial.filter(h=>h.tiempoSeg!=null).reduce((m,h)=>Math.min(m??Infinity,h.tiempoSeg),null);

    const prPeso   = valorPeso!=null   && vpEsRecordPersonal(valorPeso, mejorPesoAnt, "mayor");
    const prReps   = valorReps!=null   && vpEsRecordPersonal(valorReps, mejorRepsAnt, "mayor");
    const prRondas = valorRondas!=null && vpEsRecordPersonal(valorRondas, mejorRondasAnt, "mayor");
    const prTiempo = valorTiempoSeg!=null && vpEsRecordPersonal(valorTiempoSeg, mejorTiempoAnt, "menor");

    const esPR = prPeso || prReps || prRondas || prTiempo || forzarLogro;

    const marca = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2,6)}`,
      fecha: Date.now(),
      kg: valorPeso, reps: valorReps, rondas: valorRondas,
      tiempo: tiempo || null, tiempoSeg: valorTiempoSeg,
      series: seriesValidas.length ? seriesValidas : null,
      nota: notaLibre || null, esPR, manual: forzarLogro,
    };

    historial = [...historial, marca];
    if (firebaseOk) {
      try { await setDoc(doc(db, path), { marcas: historial }); } catch(e) {}
    }

    // Si es PR, registrar logro/trofeo
    if (esPR) {
      let tipoTrofeo = "manual";
      if (prPeso) tipoTrofeo = "peso";
      else if (prTiempo) tipoTrofeo = "tiempo";
      else if (prRondas) tipoTrofeo = "rondas";
      else if (prReps) tipoTrofeo = "reps";

      const detalle = [
        valorPeso!=null?`${valorPeso}kg`:null,
        valorReps!=null?`${valorReps} reps`:null,
        valorRondas!=null?`${valorRondas} rondas`:null,
        tiempo?`${tiempo}`:null,
      ].filter(Boolean).join(" · ");

      const logro = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2,6)}`,
        fecha: Date.now(),
        ejercicioId, ejercicioLabel: ejercicio.label,
        tipo: tipoTrofeo, detalle,
        manual: forzarLogro && !(prPeso||prReps||prRondas||prTiempo),
      };

      if (firebaseOk) {
        try {
          const snapL = await getDoc(doc(db, vpLogrosPath()));
          const logrosAct = snapL.exists() ? snapL.data().items || [] : [];
          await setDoc(doc(db, vpLogrosPath()), { items: [...logrosAct, logro] });
        } catch(e) {}
      }
      onLogroNuevo?.(logro);
    }

    setUltimoResultado({ esPR, ejercicio: ejercicio.label });
    setReps(""); setKg(""); setRondas(""); setTiempo(""); setNotaLibre(""); setForzarLogro(false);
    setSeries([]);
    setGuardando(false);
    setTimeout(()=>setUltimoResultado(null), 4000);
  }

  return (
    <div style={{border:`1px solid ${G.border}`,borderRadius:4,padding:"12px",background:G.surf,marginBottom:8}}>
      <div style={{fontSize:9,color:G.gold,letterSpacing:2,marginBottom:8}}>REGISTRAR EJERCICIO</div>

      <select value={ejercicioId} onChange={e=>setEjercicioId(e.target.value)}
        style={{...S.inp(false),marginBottom:8,cursor:"pointer"}}>
        {baseEjercicios.map(e => <option key={e.id} value={e.id}>{e.label}</option>)}
      </select>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6,marginBottom:6}}>
        <div>
          <div style={{fontSize:9,color:G.textDim,marginBottom:3}}>KG</div>
          <input value={kg} onChange={e=>setKg(e.target.value)} placeholder="0" type="text" inputMode="decimal"
            style={{...S.inp(false),textAlign:"center"}}/>
        </div>
        <div>
          <div style={{fontSize:9,color:G.textDim,marginBottom:3}}>REPS</div>
          <input value={reps} onChange={e=>setReps(e.target.value)} placeholder="0" type="text" inputMode="numeric"
            style={{...S.inp(false),textAlign:"center"}}/>
        </div>
        <div>
          <div style={{fontSize:9,color:G.textDim,marginBottom:3}}>RONDAS</div>
          <input value={rondas} onChange={e=>setRondas(e.target.value)} placeholder="0" type="text" inputMode="numeric"
            style={{...S.inp(false),textAlign:"center"}}/>
        </div>
        <div>
          <div style={{fontSize:9,color:G.textDim,marginBottom:3}}>TIEMPO (MM:SS)</div>
          <input value={tiempo} onChange={e=>setTiempo(e.target.value)} placeholder="8:42"
            style={{...S.inp(false),textAlign:"center"}}/>
        </div>
      </div>

      {/* Peso por ronda/serie — para EMOMs o WODs donde el peso varía */}
      <div style={{marginBottom:8}}>
        {series.map(s=>(
          <div key={s.id} style={{display:"flex",gap:6,alignItems:"center",marginBottom:4}}>
            <span style={{fontSize:9,color:G.gold,width:34,flexShrink:0}}>R{s.ronda}</span>
            <input value={s.peso} onChange={e=>actualizarSerie(s.id,{peso:e.target.value})}
              placeholder="kg" inputMode="decimal"
              style={{...S.inp(false),textAlign:"center",flex:1}}/>
            <button onClick={()=>quitarSerie(s.id)}
              style={{background:"transparent",border:"none",color:G.textDim,cursor:"pointer",fontSize:13,padding:"0 4px"}}>✕</button>
          </div>
        ))}
        <button onClick={agregarSerie}
          style={{width:"100%",padding:"6px",borderRadius:3,border:`1px dashed ${G.border}`,
            background:"transparent",color:G.gold,fontSize:10,cursor:"pointer",letterSpacing:.5}}>
          + peso por ronda/serie
        </button>
        {series.length>0 && (
          <div style={{fontSize:9,color:G.textDim,marginTop:4}}>
            El campo KG de arriba se actualiza solo con el máximo cargado acá (podés sobreescribirlo).
          </div>
        )}
      </div>

      <input value={notaLibre} onChange={e=>setNotaLibre(e.target.value)}
        placeholder="Nota (RX, escalado, sensación...)"
        style={{...S.inp(false),marginBottom:8,fontSize:12}}/>

      <div onClick={()=>setForzarLogro(v=>!v)}
        style={{display:"flex",alignItems:"center",gap:8,padding:"8px 10px",marginBottom:8,
          border:`1px solid ${forzarLogro?G.gold:G.border}`,borderRadius:3,cursor:"pointer",
          background:forzarLogro?G.goldDim:G.surf2}}>
        <div style={{width:16,height:16,borderRadius:2,flexShrink:0,display:"flex",
          alignItems:"center",justifyContent:"center",fontSize:10,
          border:`1.5px solid ${forzarLogro?G.gold:G.textDim}`,
          background:forzarLogro?G.gold:"transparent",color:G.bg,fontWeight:700}}>
          {forzarLogro&&"✓"}
        </div>
        <span style={{fontSize:11,color:forzarLogro?G.gold:G.textSec}}>
          ⭐ Marcar como logro manual (aunque no sea PR automático)
        </span>
      </div>

      <button onClick={registrar} disabled={guardando}
        style={{width:"100%",padding:"10px",borderRadius:3,background:G.gold,
          border:"none",color:G.bg,fontSize:12,fontWeight:700,letterSpacing:1,
          cursor:guardando?"default":"pointer",opacity:guardando?.6:1}}>
        {guardando?"GUARDANDO…":"REGISTRAR MARCA"}
      </button>

      {ultimoResultado && (
        <div style={{marginTop:10,padding:"10px",borderRadius:3,textAlign:"center",
          border:`1px solid ${ultimoResultado.esPR?G.gold:G.border}`,
          background:ultimoResultado.esPR?G.goldDim:G.surf2,
          animation:ultimoResultado.esPR?"none":"none"}}>
          {ultimoResultado.esPR ? (
            <div style={{fontSize:12,color:G.gold,fontWeight:700}}>
              🏆 ¡SUPERACIÓN PERSONAL! · {ultimoResultado.ejercicio}
            </div>
          ) : (
            <div style={{fontSize:11,color:G.textSec}}>Marca registrada · {ultimoResultado.ejercicio}</div>
          )}
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// WEARBODY IMPORT — Parseo de imagen WearJoy con Claude Vision
// Tipos soportados: correr | soga | crossfit_wod | fuerza
// ═══════════════════════════════════════════════════════════════════════════════

// Campos que extrae WearJoy según tipo de actividad
const WJ_CAMPOS = {
  correr: [
    "distanciaKm","duracion","ritmoPromedio","ritmoMaximo","frecuenciaCardiacaPromedio",
    "caloriasApp","cadenciaPromedio","pasosTotales","longitudZancadaPromedio","altitudMax","altitudMin",
    "tiempoZonaCalentamiento","tiempoZonaQuemaGrasa","tiempoZonaResistenciaAerobica","tiempoZonaResistenciaAnaerobica",
  ],
  soga: [
    "duracion","saltosTotales","caloriasApp","frecuenciaCardiacaPromedio",
  ],
  crossfit_wod: [
    "duracion","caloriasApp","frecuenciaCardiacaPromedio","frecuenciaCardiacaMax",
    "efecto_aerobico","efecto_anaerobico","tiempoRecuperacion",
  ],
  fuerza: [
    "duracion","caloriasApp","frecuenciaCardiacaPromedio","frecuenciaCardiacaMax",
    "efecto_aerobico","efecto_anaerobico","tiempoRecuperacion",
  ],
};

// Prompt por tipo para la IA
function wjPrompt(tipo) {
  const campos = WJ_CAMPOS[tipo] || WJ_CAMPOS.correr;
  const ejemplos = {
    correr: `{"distanciaKm":6.27,"duracion":"00:47:24","ritmoPromedio":"7'33''","ritmoMaximo":"6'10''","frecuenciaCardiacaPromedio":149,"caloriasApp":563.79,"cadenciaPromedio":154,"pasosTotales":7343,"longitudZancadaPromedio":92,"altitudMax":378,"altitudMin":0,"tiempoZonaCalentamiento":"00:00:52","tiempoZonaQuemaGrasa":"02:06:47","tiempoZonaResistenciaAerobica":"02:20:44","tiempoZonaResistenciaAnaerobica":"02:16:57"}`,
    soga:   `{"duracion":"00:15:00","saltosTotales":1500,"caloriasApp":180,"frecuenciaCardiacaPromedio":145}`,
    crossfit_wod: `{"duracion":"00:45:00","caloriasApp":480,"frecuenciaCardiacaPromedio":155,"frecuenciaCardiacaMax":178,"efecto_aerobico":3.0,"efecto_anaerobico":0.8,"tiempoRecuperacion":"20.5 horas"}`,
    fuerza: `{"duracion":"01:00:00","caloriasApp":350,"frecuenciaCardiacaPromedio":130,"frecuenciaCardiacaMax":165,"efecto_aerobico":1.5,"efecto_anaerobico":1.2,"tiempoRecuperacion":"24 horas"}`,
  };
  return `Sos un extractor de datos de la app WearJoy. Analizá esta imagen de resumen de entrenamiento y extraé EXACTAMENTE los campos visibles. Respondé SOLO con JSON válido, sin texto extra ni backticks. Campos a extraer: ${campos.join(", ")}. Ejemplo de formato esperado: ${ejemplos[tipo]||ejemplos.correr}. Si un campo no está visible, omitilo del JSON. Usá null para campos presentes pero ilegibles.`;
}

function VpWearjoyImport({ tipo, onDatosExtraidos }) {
  const [estado, setEstado]   = useState("idle"); // idle | procesando | ok | error
  const [preview, setPreview] = useState(null);
  const [datos,   setDatos]   = useState(null);
  const [msgError, setMsgError] = useState("");
  const fileRef = useRef(null);

  async function procesarImagen(file) {
    if (!file) return;
    setEstado("procesando"); setMsgError(""); setDatos(null);

    // Preview local
    const objUrl = URL.createObjectURL(file);
    setPreview(objUrl);

    try {
      const base64 = await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload  = () => res(r.result.split(",")[1]);
        r.onerror = () => rej(new Error("No se pudo leer el archivo"));
        r.readAsDataURL(file);
      });

      const mediaType = file.type.startsWith("image/") ? file.type : "image/jpeg";

      const resp = await fetch("/api/wearbody-import", {
        method: "POST",
        headers: await vpIaHeaders(),
        body: JSON.stringify({
          model: "claude-sonnet-4-6",
          max_tokens: 1000,
          messages: [{
            role: "user",
            content: [
              { type: "image", source: { type: "base64", media_type: mediaType, data: base64 } },
              { type: "text",  text: wjPrompt(tipo) },
            ],
          }],
        }),
      });

      const data  = await resp.json();
      if (data.error) throw new Error(data.error.message || data.error);
      const texto = (data.content || []).map(c => c.text || "").join("").trim();
      const clean = texto.replace(/```json|```/g, "").trim();
      const parsed = JSON.parse(clean);

      setDatos(parsed);
      setEstado("ok");
      onDatosExtraidos?.(parsed);
    } catch(e) {
      setEstado("error");
      setMsgError("No se pudo leer la imagen. Intentá con mejor resolución.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  const C = "#4ABFB5";

  return (
    <div style={{marginBottom:8}}>
      <input ref={fileRef} type="file" accept="image/*" style={{display:"none"}}
        onChange={e => procesarImagen(e.target.files?.[0])} />

      <button onClick={() => fileRef.current?.click()} disabled={estado==="procesando"}
        style={{width:"100%",padding:"9px",borderRadius:3,border:`1px dashed ${C}88`,
          background:`${C}0d`,color:C,fontSize:11,cursor:estado==="procesando"?"default":"pointer",
          fontWeight:600,letterSpacing:.5,fontFamily:"system-ui,sans-serif",
          opacity:estado==="procesando"?.7:1}}>
        {estado==="procesando" ? "⏳ ANALIZANDO CON IA…" : "📸 IMPORTAR DESDE WEARBODY"}
      </button>

      {estado==="ok" && datos && (
        <div style={{marginTop:6,padding:"8px 10px",background:`${C}12`,border:`1px solid ${C}44`,
          borderRadius:3,fontSize:10,color:C}}>
          ✓ Datos extraídos — {Object.keys(datos).filter(k=>datos[k]!=null).length} campos detectados
        </div>
      )}
      {estado==="error" && (
        <div style={{marginTop:6,padding:"8px 10px",background:"#2a1010",border:"1px solid #8A3A2A55",
          borderRadius:3,fontSize:10,color:"#C9724C"}}>
          ✗ {msgError}
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// REGISTRO CARDIO — Correr + Soga, con import WearJoy y PRs automáticos
// ═══════════════════════════════════════════════════════════════════════════════
function VpRegistroCardio({ onLogroNuevo, pesoDefault = 86.5 }) {
  const [tipo,           setTipo]           = useState("correr");
  // correr
  const [distancia,      setDistancia]      = useState("");
  const [duracion,       setDuracion]       = useState("");
  const [calApp,         setCalApp]         = useState("");
  const [ritmoPromedio,  setRitmoPromedio]  = useState(""); // "M'SS''" o "MM:SS" — solo display/guardado
  const [ritmoMaximo,    setRitmoMaximo]    = useState("");
  const [cadencia,       setCadencia]       = useState("");
  const [pasosTotales,   setPasosTotales]   = useState("");
  const [longitudZancada,setLongitudZancada]= useState("");
  const [fcPromedio,     setFcPromedio]     = useState("");
  const [fcMax,          setFcMax]          = useState("");
  // zonas FC (correr)
  const [zonaCalentamiento,  setZonaCalentamiento]  = useState("");
  const [zonaQuemaGrasa,     setZonaQuemaGrasa]     = useState("");
  const [zonaAerobica,       setZonaAerobica]       = useState("");
  const [zonaAnaerobica,     setZonaAnaerobica]     = useState("");
  // soga
  const [sogaDuracion,   setSogaDuracion]   = useState("");
  const [saltos,         setSaltos]         = useState("");
  const [sogaCal,        setSogaCal]        = useState("");
  const [sogaFcPromedio, setSogaFcPromedio] = useState("");
  // comunes
  const [peso,           setPeso]           = useState(String(pesoDefault));
  const [chaleco,        setChaleco]        = useState("0");
  const [nota,           setNota]           = useState("");
  const [forzarLogro,    setForzarLogro]    = useState(false);
  const [guardando,      setGuardando]      = useState(false);
  const [ultimoRes,      setUltimoRes]      = useState(null);
  const [historial,      setHistorial]      = useState([]);
  const [loadingHist,    setLoadingHist]    = useState(true);
  const [mostrarZonas,   setMostrarZonas]   = useState(false);

  useEffect(() => {
    setHistorial([]); setLoadingHist(true);
    if (!firebaseOk) { setLoadingHist(false); return; }
    getDoc(doc(db, vpCardioPath(tipo)))
      .then(snap => setHistorial(snap.exists() ? snap.data().marcas || [] : []))
      .catch(() => {})
      .finally(() => setLoadingHist(false));
  }, [tipo]);

  // Relleno automático cuando WearJoy devuelve datos
  function aplicarDatosWJ(d) {
    if (!d) return;
    if (tipo === "correr") {
      if (d.distanciaKm     != null) setDistancia(String(d.distanciaKm));
      if (d.duracion)                setDuracion(d.duracion.replace(/^00:/,""));
      if (d.caloriasApp     != null) setCalApp(String(d.caloriasApp));
      if (d.ritmoPromedio)           setRitmoPromedio(d.ritmoPromedio);
      if (d.ritmoMaximo)             setRitmoMaximo(d.ritmoMaximo);
      if (d.cadenciaPromedio!= null) setCadencia(String(d.cadenciaPromedio));
      if (d.pasosTotales    != null) setPasosTotales(String(d.pasosTotales));
      if (d.longitudZancadaPromedio != null) setLongitudZancada(String(d.longitudZancadaPromedio));
      if (d.frecuenciaCardiacaPromedio != null) setFcPromedio(String(d.frecuenciaCardiacaPromedio));
      if (d.tiempoZonaCalentamiento)       setZonaCalentamiento(d.tiempoZonaCalentamiento);
      if (d.tiempoZonaQuemaGrasa)          setZonaQuemaGrasa(d.tiempoZonaQuemaGrasa);
      if (d.tiempoZonaResistenciaAerobica) setZonaAerobica(d.tiempoZonaResistenciaAerobica);
      if (d.tiempoZonaResistenciaAnaerobica) setZonaAnaerobica(d.tiempoZonaResistenciaAnaerobica);
    } else {
      if (d.duracion)             setSogaDuracion(d.duracion.replace(/^00:/,""));
      if (d.saltosTotales != null)setSaltos(String(d.saltosTotales));
      if (d.caloriasApp   != null)setSogaCal(String(d.caloriasApp));
      if (d.frecuenciaCardiacaPromedio != null) setSogaFcPromedio(String(d.frecuenciaCardiacaPromedio));
    }
    setMostrarZonas(true);
  }

  // Cálculos derivados
  const durSeg     = vpDuracionASegundos(duracion);
  const distNum    = parseFloat(String(distancia).replace(",", ".")) || 0;
  // Ritmo: si el usuario importó de WearJoy usamos ese, si no calculamos
  const ritmoSegCalc = (durSeg && distNum >= 0.01) ? durSeg / distNum : null;
  // Para PRs usamos siempre el seg/km calculado (más preciso)
  const ritmoSegPR   = ritmoSegCalc;
  const ritmoDisplay = ritmoPromedio || vpSegundosARitmo(ritmoSegCalc);

  const pesoNum    = parseFloat(String(peso).replace(",", "."))    || pesoDefault;
  const chalecoNum = parseFloat(String(chaleco).replace(",", ".")) || 0;
  const calAppNum  = parseFloat(String(tipo === "soga" ? sogaCal : calApp).replace(",", ".")) || 0;
  const calAjustadas = (chalecoNum > 0 && pesoNum > 0 && calAppNum > 0)
    ? Math.round(calAppNum * (pesoNum + chalecoNum) / pesoNum)
    : calAppNum > 0 ? Math.round(calAppNum) : null;

  function resetCorrer() {
    setDistancia(""); setDuracion(""); setCalApp(""); setRitmoPromedio(""); setRitmoMaximo("");
    setCadencia(""); setPasosTotales(""); setLongitudZancada(""); setFcPromedio(""); setFcMax("");
    setZonaCalentamiento(""); setZonaQuemaGrasa(""); setZonaAerobica(""); setZonaAnaerobica("");
  }
  function resetSoga() { setSogaDuracion(""); setSaltos(""); setSogaCal(""); setSogaFcPromedio(""); }

  async function registrar() {
    setGuardando(true);
    const path = vpCardioPath(tipo);
    let hist = [];
    if (firebaseOk) {
      try { const s = await getDoc(doc(db, path)); hist = s.exists() ? s.data().marcas || [] : []; }
      catch(e) {}
    }

    let marca = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      fecha: Date.now(), tipo,
      nota: nota || null, pesoKg: pesoNum,
      chalecoKg: chalecoNum || null, calAjustadas,
      esPR: false, manual: forzarLogro,
    };

    let esPR = false, tipoTrofeo = "manual", detalleLogro = "";

    if (tipo === "correr") {
      const distVal = distNum > 0 ? distNum : null;
      const durVal  = durSeg  > 0 ? durSeg  : null;
      Object.assign(marca, {
        distanciaKm: distVal, duracionSeg: durVal,
        ritmoSegKm: ritmoSegCalc,
        ritmoPromedio: ritmoPromedio || null,
        ritmoMaximo:   ritmoMaximo   || null,
        calApp: calAppNum || null,
        cadencia:      cadencia      ? parseInt(cadencia)      : null,
        pasosTotales:  pasosTotales  ? parseInt(pasosTotales)  : null,
        longitudZancada: longitudZancada ? parseInt(longitudZancada) : null,
        fcPromedio:    fcPromedio    ? parseInt(fcPromedio)    : null,
        fcMax:         fcMax         ? parseInt(fcMax)         : null,
        zonas: { calentamiento: zonaCalentamiento||null, quemaGrasa: zonaQuemaGrasa||null,
                 aerobica: zonaAerobica||null, anaerobica: zonaAnaerobica||null },
      });

      const mejorDistAnt  = hist.filter(h=>h.distanciaKm!=null).reduce((m,h)=>Math.max(m??-Infinity, h.distanciaKm), null);
      const mejorRitmoAnt = hist.filter(h=>h.ritmoSegKm!=null).reduce((m,h)=>Math.min(m??Infinity, h.ritmoSegKm), null);
      const prDist  = distVal    != null && vpEsRecordPersonal(distVal,    mejorDistAnt,  "mayor");
      const prRitmo = ritmoSegPR != null && distNum >= 3 && vpEsRecordPersonal(ritmoSegPR, mejorRitmoAnt, "menor");

      esPR = prDist || prRitmo || forzarLogro;
      marca.esPR = esPR;
      if (prDist)       tipoTrofeo = "distancia";
      else if (prRitmo) tipoTrofeo = "ritmo";

      detalleLogro = [
        distVal           ? `${distVal.toFixed(2)} km`    : null,
        duracion          ? duracion                       : null,
        ritmoDisplay !== "—" ? `Ritmo: ${ritmoDisplay}`   : null,
        calAjustadas      ? `${calAjustadas} kcal`        : null,
        fcPromedio        ? `FC: ${fcPromedio} bpm`       : null,
      ].filter(Boolean).join(" · ");

    } else {
      const sogaDurSeg = vpDuracionASegundos(sogaDuracion);
      const saltosVal  = saltos ? parseInt(saltos) : null;
      Object.assign(marca, {
        duracionSeg: sogaDurSeg, saltos: saltosVal,
        calApp: calAppNum || null,
        fcPromedio: sogaFcPromedio ? parseInt(sogaFcPromedio) : null,
      });

      const mejorSaltosAnt = hist.filter(h=>h.saltos!=null).reduce((m,h)=>Math.max(m??-Infinity, h.saltos), null);
      const mejorDurAnt    = hist.filter(h=>h.duracionSeg!=null).reduce((m,h)=>Math.max(m??-Infinity, h.duracionSeg), null);
      const prSaltos = saltosVal  != null && vpEsRecordPersonal(saltosVal,  mejorSaltosAnt, "mayor");
      const prDur    = sogaDurSeg != null && vpEsRecordPersonal(sogaDurSeg, mejorDurAnt,    "mayor");

      esPR = prSaltos || prDur || forzarLogro;
      marca.esPR = esPR;
      if (prSaltos)   tipoTrofeo = "saltos";
      else if (prDur) tipoTrofeo = "tiempo";

      detalleLogro = [
        saltosVal    ? `${saltosVal.toLocaleString()} saltos` : null,
        sogaDuracion ? sogaDuracion                           : null,
        calAjustadas ? `${calAjustadas} kcal`                : null,
      ].filter(Boolean).join(" · ");
    }

    hist = [...hist, marca];
    if (firebaseOk) {
      try { await setDoc(doc(db, vpCardioPath(tipo)), { marcas: hist }); } catch(e) {}
    }
    setHistorial(hist);

    if (esPR) {
      const logro = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        fecha: Date.now(),
        ejercicioId:    `cardio_${tipo}`,
        ejercicioLabel: VP_TIPOS_CARDIO.find(t=>t.id===tipo)?.label || tipo,
        tipo: tipoTrofeo, detalle: detalleLogro,
        manual: forzarLogro && tipoTrofeo === "manual",
      };
      if (firebaseOk) {
        try {
          const snapL = await getDoc(doc(db, vpLogrosPath()));
          const logrosAct = snapL.exists() ? snapL.data().items || [] : [];
          await setDoc(doc(db, vpLogrosPath()), { items: [...logrosAct, logro] });
        } catch(e) {}
      }
      onLogroNuevo?.(logro);
    }

    setUltimoRes({ esPR, detalleLogro, tipoTrofeo });
    resetCorrer(); resetSoga(); setNota(""); setForzarLogro(false);
    setGuardando(false);
    setTimeout(() => setUltimoRes(null), 5000);
  }

  const ultimasMarcas = [...historial].reverse().slice(0, 5);
  const C = "#4ABFB5";

  return (
    <div style={{border:`1px solid ${C}44`,borderRadius:4,padding:"12px",background:`${C}06`,marginBottom:8}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
        <div style={{fontSize:9,color:C,letterSpacing:2}}>CARDIO</div>
      </div>

      {/* Selector tipo */}
      <div style={{display:"flex",gap:6,marginBottom:10}}>
        {VP_TIPOS_CARDIO.map(t=>(
          <button key={t.id} onClick={()=>setTipo(t.id)}
            style={{flex:1,padding:"8px",fontSize:12,borderRadius:3,cursor:"pointer",
              fontFamily:"system-ui,sans-serif",
              border:`1px solid ${tipo===t.id?C:G.border}`,
              background:tipo===t.id?`${C}18`:G.surf2,
              color:tipo===t.id?C:G.textSec,fontWeight:tipo===t.id?600:400}}>
            {t.label}
          </button>
        ))}
      </div>

      {/* Import WearJoy */}
      <VpWearjoyImport tipo={tipo} onDatosExtraidos={aplicarDatosWJ} />

      {tipo === "correr" ? (
        <>
          {/* Distancia + Duración */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6,marginBottom:6}}>
            <div>
              <div style={{fontSize:9,color:G.textDim,marginBottom:3}}>DISTANCIA (km)</div>
              <input value={distancia} onChange={e=>setDistancia(e.target.value)}
                placeholder="6.27" inputMode="decimal" style={{...S.inp(false),textAlign:"center"}}/>
            </div>
            <div>
              <div style={{fontSize:9,color:G.textDim,marginBottom:3}}>DURACIÓN</div>
              <input value={duracion} onChange={e=>setDuracion(e.target.value)}
                placeholder="47:24" style={{...S.inp(false),textAlign:"center"}}/>
            </div>
          </div>

          {/* Ritmo — display calculado o importado */}
          {(ritmoDisplay !== "—" || ritmoPromedio) && (
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6,marginBottom:6}}>
              <div style={{padding:"7px",background:`${C}18`,border:`1px solid ${C}44`,borderRadius:3,textAlign:"center"}}>
                <div style={{fontSize:8,color:G.textDim,marginBottom:2}}>RITMO PROMEDIO</div>
                <div style={{fontSize:15,fontWeight:700,color:C}}>{ritmoDisplay}</div>
                {distNum > 0 && distNum < 3 && <div style={{fontSize:8,color:G.textDim,marginTop:2}}>PR solo ≥ 3km</div>}
              </div>
              {ritmoMaximo && (
                <div style={{padding:"7px",background:"#1a1a1a",border:`1px solid ${G.border}`,borderRadius:3,textAlign:"center"}}>
                  <div style={{fontSize:8,color:G.textDim,marginBottom:2}}>RITMO MÁXIMO</div>
                  <div style={{fontSize:15,fontWeight:700,color:G.textSec}}>{ritmoMaximo}</div>
                </div>
              )}
            </div>
          )}

          {/* Calorías + FC */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6,marginBottom:6}}>
            <div>
              <div style={{fontSize:9,color:G.textDim,marginBottom:3}}>CALORÍAS (app)</div>
              <input value={calApp} onChange={e=>setCalApp(e.target.value)}
                placeholder="563" inputMode="numeric" style={{...S.inp(false),textAlign:"center"}}/>
            </div>
            <div>
              <div style={{fontSize:9,color:G.textDim,marginBottom:3}}>FC PROMEDIO (bpm)</div>
              <input value={fcPromedio} onChange={e=>setFcPromedio(e.target.value)}
                placeholder="149" inputMode="numeric" style={{...S.inp(false),textAlign:"center"}}/>
            </div>
          </div>

          {/* Cadencia + Pasos + Zancada */}
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:6,marginBottom:6}}>
            <div>
              <div style={{fontSize:9,color:G.textDim,marginBottom:3}}>CADENCIA (p/m)</div>
              <input value={cadencia} onChange={e=>setCadencia(e.target.value)}
                placeholder="154" inputMode="numeric" style={{...S.inp(false),textAlign:"center"}}/>
            </div>
            <div>
              <div style={{fontSize:9,color:G.textDim,marginBottom:3}}>PASOS</div>
              <input value={pasosTotales} onChange={e=>setPasosTotales(e.target.value)}
                placeholder="7343" inputMode="numeric" style={{...S.inp(false),textAlign:"center"}}/>
            </div>
            <div>
              <div style={{fontSize:9,color:G.textDim,marginBottom:3}}>ZANCADA (cm)</div>
              <input value={longitudZancada} onChange={e=>setLongitudZancada(e.target.value)}
                placeholder="92" inputMode="numeric" style={{...S.inp(false),textAlign:"center"}}/>
            </div>
          </div>

          {/* Zonas FC — colapsables */}
          {(zonaCalentamiento||zonaQuemaGrasa||zonaAerobica||zonaAnaerobica) && (
            <div style={{marginBottom:6}}>
              <div onClick={()=>setMostrarZonas(v=>!v)}
                style={{fontSize:9,color:G.textDim,letterSpacing:1,marginBottom:mostrarZonas?6:0,
                  cursor:"pointer",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                <span>❤️ ZONAS DE FRECUENCIA CARDÍACA</span>
                <span style={{fontSize:10}}>{mostrarZonas?"▲":"▼"}</span>
              </div>
              {mostrarZonas && (
                <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:4}}>
                  {[
                    ["🔵 Calentamiento", zonaCalentamiento, setZonaCalentamiento],
                    ["🟢 Quema de grasa", zonaQuemaGrasa,   setZonaQuemaGrasa],
                    ["🟡 Resist. aeróbica", zonaAerobica,   setZonaAerobica],
                    ["🔴 Resist. anaeróbica",zonaAnaerobica,setZonaAnaerobica],
                  ].map(([lbl,val,setter])=>(
                    <div key={lbl}>
                      <div style={{fontSize:8,color:G.textDim,marginBottom:2}}>{lbl}</div>
                      <input value={val} onChange={e=>setter(e.target.value)} placeholder="00:00:00"
                        style={{...S.inp(false),fontSize:11,textAlign:"center"}}/>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      ) : (
        /* SOGA */
        <>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6,marginBottom:6}}>
            <div>
              <div style={{fontSize:9,color:G.textDim,marginBottom:3}}>DURACIÓN</div>
              <input value={sogaDuracion} onChange={e=>setSogaDuracion(e.target.value)}
                placeholder="15:00" style={{...S.inp(false),textAlign:"center"}}/>
            </div>
            <div>
              <div style={{fontSize:9,color:G.textDim,marginBottom:3}}>SALTOS TOTALES</div>
              <input value={saltos} onChange={e=>setSaltos(e.target.value)}
                placeholder="1500" inputMode="numeric" style={{...S.inp(false),textAlign:"center"}}/>
            </div>
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6,marginBottom:6}}>
            <div>
              <div style={{fontSize:9,color:G.textDim,marginBottom:3}}>CALORÍAS (app)</div>
              <input value={sogaCal} onChange={e=>setSogaCal(e.target.value)}
                placeholder="180" inputMode="numeric" style={{...S.inp(false),textAlign:"center"}}/>
            </div>
            <div>
              <div style={{fontSize:9,color:G.textDim,marginBottom:3}}>FC PROMEDIO (bpm)</div>
              <input value={sogaFcPromedio} onChange={e=>setSogaFcPromedio(e.target.value)}
                placeholder="145" inputMode="numeric" style={{...S.inp(false),textAlign:"center"}}/>
            </div>
          </div>
        </>
      )}

      {/* Peso + Chaleco */}
      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:6,marginBottom:6}}>
        <div>
          <div style={{fontSize:9,color:G.textDim,marginBottom:3}}>PESO CORPORAL (kg)</div>
          <input value={peso} onChange={e=>setPeso(e.target.value)}
            placeholder="86.5" inputMode="decimal" style={{...S.inp(false),textAlign:"center"}}/>
        </div>
        <div>
          <div style={{fontSize:9,color:G.textDim,marginBottom:3}}>CHALECO / EXTRA (kg)</div>
          <input value={chaleco} onChange={e=>setChaleco(e.target.value)}
            placeholder="0" inputMode="decimal" style={{...S.inp(false),textAlign:"center"}}/>
        </div>
      </div>

      {/* Calorías ajustadas por chaleco */}
      {chalecoNum > 0 && calAppNum > 0 && (
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",
          padding:"6px 10px",marginBottom:6,background:"#1a140a",
          border:`1px solid ${G.gold}44`,borderRadius:3}}>
          <span style={{fontSize:10,color:G.textDim}}>Kcal ajustadas ({pesoNum}+{chalecoNum} kg)</span>
          <span style={{fontSize:13,fontWeight:700,color:G.gold}}>{calAjustadas} kcal</span>
        </div>
      )}

      <input value={nota} onChange={e=>setNota(e.target.value)}
        placeholder="Nota (RPE, terreno, clima...)"
        style={{...S.inp(false),marginBottom:8,fontSize:12}}/>

      {/* Logro manual */}
      <div onClick={()=>setForzarLogro(v=>!v)}
        style={{display:"flex",alignItems:"center",gap:8,padding:"8px 10px",marginBottom:8,
          border:`1px solid ${forzarLogro?G.gold:G.border}`,borderRadius:3,cursor:"pointer",
          background:forzarLogro?G.goldDim:G.surf2}}>
        <div style={{width:16,height:16,borderRadius:2,flexShrink:0,
          display:"flex",alignItems:"center",justifyContent:"center",
          fontSize:10,border:`1.5px solid ${forzarLogro?G.gold:G.textDim}`,
          background:forzarLogro?G.gold:"transparent",color:G.bg,fontWeight:700}}>
          {forzarLogro && "✓"}
        </div>
        <span style={{fontSize:11,color:forzarLogro?G.gold:G.textSec,fontFamily:"system-ui,sans-serif"}}>
          ⭐ Marcar como logro manual
        </span>
      </div>

      <button onClick={registrar} disabled={guardando}
        style={{width:"100%",padding:"10px",borderRadius:3,background:C,border:"none",
          color:"#000",fontSize:12,fontWeight:700,letterSpacing:1,
          cursor:guardando?"default":"pointer",opacity:guardando?.6:1,
          fontFamily:"system-ui,sans-serif"}}>
        {guardando ? "GUARDANDO…" : "REGISTRAR SESIÓN"}
      </button>

      {ultimoRes && (
        <div style={{marginTop:8,padding:"10px",borderRadius:3,textAlign:"center",
          border:`1px solid ${ultimoRes.esPR?(VP_TROFEOS[ultimoRes.tipoTrofeo]?.color||G.gold):G.border}`,
          background:ultimoRes.esPR?`${VP_TROFEOS[ultimoRes.tipoTrofeo]?.color||G.gold}18`:G.surf2}}>
          <div style={{fontSize:14,marginBottom:4}}>
            {ultimoRes.esPR ? `${VP_TROFEOS[ultimoRes.tipoTrofeo]?.emoji||"🏆"} ¡NUEVO PR!` : "✓ Sesión registrada"}
          </div>
          {ultimoRes.detalleLogro && <div style={{fontSize:11,color:G.textSec}}>{ultimoRes.detalleLogro}</div>}
        </div>
      )}

      {/* Historial — últimas 5 */}
      {(historial.length > 0 || loadingHist) && (
        <div style={{marginTop:12}}>
          <div style={{fontSize:9,color:G.textDim,letterSpacing:2,marginBottom:6}}>ÚLTIMAS SESIONES</div>
          {loadingHist
            ? <div style={{fontSize:10,color:G.textDim,textAlign:"center",padding:8}}>cargando...</div>
            : ultimasMarcas.map(m => {
                const esCorrida = m.tipo === "correr";
                const fechaFmt  = new Date(m.fecha).toLocaleDateString("es-AR",{day:"2-digit",month:"2-digit"});
                return (
                  <div key={m.id}
                    style={{display:"flex",gap:8,alignItems:"center",padding:"7px 8px",marginBottom:4,
                      borderRadius:3,border:`1px solid ${m.esPR?C+"66":G.border}`,
                      background:m.esPR?`${C}0d`:G.surf2}}>
                    <span style={{fontSize:9,color:G.textDim,minWidth:30,flexShrink:0}}>{fechaFmt}</span>
                    <div style={{flex:1,fontSize:11,lineHeight:1.5}}>
                      {esCorrida ? (
                        <>
                          {m.distanciaKm  != null && <strong style={{color:C}}>{m.distanciaKm.toFixed(2)} km </strong>}
                          {m.ritmoSegKm   != null && <span style={{color:G.textSec}}>{vpSegundosARitmo(m.ritmoSegKm)} </span>}
                          {m.fcPromedio   != null && <span style={{color:"#C9724C"}}>FC:{m.fcPromedio} </span>}
                          {m.calAjustadas != null && <span style={{color:G.textDim}}>{m.calAjustadas}kcal</span>}
                        </>
                      ) : (
                        <>
                          {m.saltos       != null && <strong style={{color:"#C97AC9"}}>{m.saltos.toLocaleString()} saltos </strong>}
                          {m.duracionSeg  != null && <span style={{color:G.textSec}}>{Math.floor(m.duracionSeg/60)}'{String(m.duracionSeg%60).padStart(2,"0")}'' </span>}
                          {m.calAjustadas != null && <span style={{color:G.textDim}}>{m.calAjustadas}kcal</span>}
                        </>
                      )}
                    </div>
                    {m.esPR && <span style={{fontSize:12,flexShrink:0}}>{VP_TROFEOS[m.tipoTrofeo]?.emoji||"🏆"}</span>}
                  </div>
                );
              })
          }
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// WEARBODY IMPORT — Para CrossFit WOD y Fuerza (solo métricas de la sesión)
// Preserva el registro manual de ejercicios; agrega kcal y datos de la app
// ═══════════════════════════════════════════════════════════════════════════════
function VpWearjoyEntrenamiento({ tipo, onDatosAplicados }) {
  // tipo: "crossfit_wod" | "fuerza"
  const [estado,   setEstado]   = useState("idle");
  const [datos,    setDatos]    = useState(null);
  const [guardado, setGuardado] = useState(false);
  const fileRef = useRef(null);

  async function procesarImagen(file) {
    if (!file) return;
    setEstado("procesando"); setDatos(null); setGuardado(false);
    try {
      const base64 = await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload  = () => res(r.result.split(",")[1]);
        r.onerror = () => rej(new Error("error"));
        r.readAsDataURL(file);
      });
      const resp = await fetch("/api/wearbody-import", {
        method: "POST",
        headers: await vpIaHeaders(),
        body: JSON.stringify({
          model: "claude-sonnet-4-6", max_tokens: 800,
          messages: [{ role:"user", content:[
            { type:"image", source:{ type:"base64", media_type: file.type||"image/jpeg", data: base64 }},
            { type:"text",  text: wjPrompt(tipo) },
          ]}],
        }),
      });
      const data  = await resp.json();
      if (data.error) throw new Error(data.error.message || data.error);
      const texto = (data.content||[]).map(c=>c.text||"").join("").trim();
      const parsed = JSON.parse(texto.replace(/```json|```/g,"").trim());
      setDatos(parsed);
      setEstado("ok");
    } catch(e) { setEstado("error"); }
    if (fileRef.current) fileRef.current.value = "";
  }

  async function guardar() {
    if (!datos || !firebaseOk) { onDatosAplicados?.(datos); setGuardado(true); return; }
    try {
      const path = vpWearjoyPath(tipo);
      const snap = await getDoc(doc(db, path));
      const prev = snap.exists() ? snap.data().sesiones || [] : [];
      const entrada = { ...datos, id:`${Date.now()}`, fecha: Date.now(), tipo };
      await setDoc(doc(db, path), { sesiones: [...prev, entrada] });
    } catch(e) {}
    onDatosAplicados?.(datos);
    setGuardado(true);
  }

  const C = tipo === "crossfit_wod" ? "#A07AC9" : "#7AB85A";
  const label = tipo === "crossfit_wod" ? "WOD" : "FUERZA";

  return (
    <div style={{marginBottom:8}}>
      <input ref={fileRef} type="file" accept="image/*" style={{display:"none"}}
        onChange={e=>procesarImagen(e.target.files?.[0])} />

      <button onClick={()=>fileRef.current?.click()} disabled={estado==="procesando"}
        style={{width:"100%",padding:"8px",borderRadius:3,border:`1px dashed ${C}88`,
          background:`${C}0d`,color:C,fontSize:11,cursor:estado==="procesando"?"default":"pointer",
          fontWeight:600,letterSpacing:.5,fontFamily:"system-ui,sans-serif"}}>
        {estado==="procesando" ? "⏳ ANALIZANDO…" : `📸 IMPORTAR ${label} DESDE WEARBODY`}
      </button>

      {estado==="ok" && datos && !guardado && (
        <div style={{marginTop:6,padding:"10px",background:`${C}0d`,border:`1px solid ${C}44`,borderRadius:3}}>
          <div style={{fontSize:9,color:C,letterSpacing:1,marginBottom:6}}>DATOS DETECTADOS — {label}</div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:4,marginBottom:8}}>
            {[
              ["Duración",  datos.duracion],
              ["Calorías",  datos.caloriasApp ? `${datos.caloriasApp} kcal` : null],
              ["FC prom.",  datos.frecuenciaCardiacaPromedio ? `${datos.frecuenciaCardiacaPromedio} bpm` : null],
              ["FC máx.",   datos.frecuenciaCardiacaMax      ? `${datos.frecuenciaCardiacaMax} bpm`      : null],
              ["Ef. aerob.",datos.efecto_aerobico   ? `${datos.efecto_aerobico}`   : null],
              ["Ef. anaer.",datos.efecto_anaerobico ? `${datos.efecto_anaerobico}` : null],
              ["Recuperac.",datos.tiempoRecuperacion],
            ].filter(([,v])=>v!=null).map(([lbl,val])=>(
              <div key={lbl} style={{background:G.surf2,borderRadius:3,padding:"5px 7px"}}>
                <div style={{fontSize:8,color:G.textDim,marginBottom:2}}>{lbl}</div>
                <div style={{fontSize:11,fontWeight:600,color:G.text}}>{val}</div>
              </div>
            ))}
          </div>
          <button onClick={guardar}
            style={{width:"100%",padding:"8px",borderRadius:3,background:C,border:"none",
              color:"#000",fontSize:11,fontWeight:700,cursor:"pointer",fontFamily:"system-ui,sans-serif"}}>
            GUARDAR DATOS DE SESIÓN
          </button>
        </div>
      )}
      {guardado && (
        <div style={{marginTop:6,padding:"7px",background:`${C}12`,border:`1px solid ${C}44`,
          borderRadius:3,fontSize:10,color:C,textAlign:"center"}}>
          ✓ Datos de sesión guardados
        </div>
      )}
      {estado==="error" && (
        <div style={{marginTop:6,padding:"7px",background:"#2a1010",border:"1px solid #8A3A2A55",
          borderRadius:3,fontSize:10,color:"#C9724C"}}>
          ✗ No se pudo leer la imagen. Intentá con mejor resolución.
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// IMPORTAR RUTINA DESDE FOTO — Lee la pizarra del box y separa FUERZA (EMOM/
// weightlifting) de WOD (metcon/AMRAP), matcheando contra la base de ejercicios
// ═══════════════════════════════════════════════════════════════════════════════
const PROMPT_RUTINA_PIZARRA = `Esta es una foto de la pizarra de un box de Crossfit en Argentina.
Separá el contenido en dos bloques:
- "fuerza": la parte de levantamiento/weightlifting (ej. EMOM, series de fuerza pura), cada movimiento tal cual aparece escrito.
- "wod": la parte de metcon/WOD/AMRAP (todo lo que no sea la parte de fuerza), cada movimiento tal cual aparece escrito.
Ignorá encabezados, nombres de personas, tablas de máximos y textos motivacionales.
Respondé SOLO JSON válido, sin texto adicional, con este formato exacto:
{"fuerza": ["movimiento 1", "movimiento 2"], "wod": ["movimiento 1", "movimiento 2"]}`;

function vpNormalizar(t) {
  return (t||"").toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g,"")
    .replace(/[^a-z0-9 ]/g," ");
}

function vpMatchEjercicio(texto, lista) {
  const norm = vpNormalizar(texto);
  let mejor = null, mejorScore = 0;
  for (const ej of lista) {
    const palabrasLabel = vpNormalizar(ej.label).split(" ").filter(Boolean);
    let score = 0;
    for (const p of palabrasLabel) if (p.length>2 && norm.includes(p)) score++;
    if (score > mejorScore) { mejorScore = score; mejor = ej; }
  }
  return mejorScore > 0 ? mejor : null;
}

function VpImportarRutinaFoto({ onSeleccionarFuerza, onSeleccionarWod }) {
  const [estado, setEstado] = useState("idle");
  const [resultado, setResultado] = useState(null); // {fuerza:[{texto,match}], wod:[{texto,match}]}
  const fileRef = useRef(null);

  async function procesar(file) {
    if (!file) return;
    setEstado("procesando"); setResultado(null);
    try {
      const base64 = await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload  = () => res(r.result.split(",")[1]);
        r.onerror = () => rej(new Error("error"));
        r.readAsDataURL(file);
      });
      const resp = await fetch("/api/wearbody-import", {
        method: "POST",
        headers: await vpIaHeaders(),
        body: JSON.stringify({
          model: "claude-sonnet-4-6", max_tokens: 600,
          messages: [{ role:"user", content:[
            { type:"image", source:{ type:"base64", media_type: file.type||"image/jpeg", data: base64 }},
            { type:"text",  text: PROMPT_RUTINA_PIZARRA },
          ]}],
        }),
      });
      const data = await resp.json();
      if (data.error) throw new Error(data.error.message || data.error);
      const texto  = (data.content||[]).map(c=>c.text||"").join("").trim();
      const parsed = JSON.parse(texto.replace(/```json|```/g,"").trim());

      setResultado({
        fuerza: (parsed.fuerza||[]).map(t => ({ texto:t, match: vpMatchEjercicio(t, VP_EJERCICIOS_FUERZA_EXT) })),
        wod:    (parsed.wod   ||[]).map(t => ({ texto:t, match: vpMatchEjercicio(t, VP_EJERCICIOS_CROSSFIT)  })),
      });
      setEstado("ok");
    } catch(e) { setEstado("error"); }
    if (fileRef.current) fileRef.current.value = "";
  }

  return (
    <div style={{border:`1px solid ${G.goldMid||G.gold}44`,borderRadius:4,padding:"12px",background:G.surf,marginBottom:8}}>
      <div style={{fontSize:9,color:G.gold,letterSpacing:2,marginBottom:8}}>📷 IMPORTAR RUTINA DESDE FOTO (PIZARRA)</div>

      <input ref={fileRef} type="file" accept="image/*" style={{display:"none"}}
        onChange={e=>procesar(e.target.files?.[0])} />
      <button onClick={()=>fileRef.current?.click()} disabled={estado==="procesando"}
        style={{width:"100%",padding:"9px",borderRadius:3,border:`1px dashed ${G.gold}`,
          background:"transparent",color:G.gold,fontSize:11,fontWeight:600,letterSpacing:.5,
          cursor:estado==="procesando"?"default":"pointer",fontFamily:"system-ui,sans-serif"}}>
        {estado==="procesando" ? "⏳ LEYENDO PIZARRA…" : "SUBIR FOTO DE LA PIZARRA"}
      </button>

      {estado==="error" && (
        <div style={{marginTop:6,padding:"7px",background:"#2a1010",border:"1px solid #8A3A2A55",
          borderRadius:3,fontSize:10,color:"#C9724C"}}>
          ✗ No se pudo leer la pizarra. Cargá los movimientos a mano abajo.
        </div>
      )}

      {resultado && (
        <div style={{marginTop:8}}>
          {["fuerza","wod"].map(seccion => resultado[seccion].length>0 && (
            <div key={seccion} style={{marginBottom:8}}>
              <div style={{fontSize:8,color:G.textDim,letterSpacing:1,marginBottom:4}}>
                {seccion==="fuerza" ? "DETECTADO EN FUERZA (EMOM)" : "DETECTADO EN WOD"}
              </div>
              <div style={{display:"flex",flexWrap:"wrap",gap:5}}>
                {resultado[seccion].map((r,i)=>(
                  <button key={i}
                    disabled={!r.match}
                    onClick={()=>{
                      if (!r.match) return;
                      if (seccion==="fuerza") onSeleccionarFuerza?.(r.match.id);
                      else onSeleccionarWod?.(r.match.id);
                    }}
                    title={r.match ? `Seleccionar "${r.match.label}"` : "No se encontró un ejercicio equivalente — cargalo a mano"}
                    style={{padding:"5px 9px",borderRadius:12,fontSize:10,
                      border:`1px solid ${r.match?G.gold:G.border}`,
                      background:r.match?G.goldDim:G.surf2,
                      color:r.match?G.gold:G.textDim,
                      cursor:r.match?"pointer":"default",
                      fontFamily:"system-ui,sans-serif"}}>
                    {r.texto}{r.match?"":" (sin match)"}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div style={{fontSize:9,color:G.textDim}}>
            Tocá un movimiento para seleccionarlo abajo y cargar el peso por ronda.
          </div>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// HISTORIAL DE FITNESS — Sesiones WearJoy + marcas de ejercicios + cardio
// ═══════════════════════════════════════════════════════════════════════════════
function vpFechaLarga(ts) {
  return new Date(ts).toLocaleDateString("es-AR",
    { day:"2-digit", month:"2-digit", year:"numeric", hour:"2-digit", minute:"2-digit" });
}

function VpHistorialFitness({ onBack }) {
  const [tab, setTab] = useState("wearjoy"); // wearjoy | ejercicios | cardio

  return (
    <div style={{fontFamily:"system-ui,sans-serif",maxWidth:430,margin:"0 auto",
      color:G.text,paddingBottom:40,minHeight:"100vh",background:G.bg,padding:"1rem"}}>

      <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:12}}>
        <button onClick={onBack} style={S.btn(false,false)}>← Volver</button>
        <div style={{fontSize:13,fontWeight:600,color:G.gold,letterSpacing:1}}>
          📊 HISTORIAL Y REGISTROS
        </div>
      </div>

      <div style={{display:"flex",gap:3,marginBottom:12}}>
        {[["wearjoy","WEARJOY"],["ejercicios","EJERCICIOS"],["cardio","CARDIO"]].map(([id,lbl])=>(
          <button key={id} onClick={()=>setTab(id)}
            style={{flex:1,padding:"9px",fontSize:10,letterSpacing:1,borderRadius:3,cursor:"pointer",
              border:`1px solid ${tab===id?G.gold:G.border}`,
              background:tab===id?G.goldDim:G.surf2,
              color:tab===id?G.gold:G.textSec,fontWeight:tab===id?700:400}}>
            {lbl}
          </button>
        ))}
      </div>

      {tab==="wearjoy"   && <VpHistorialWearjoy />}
      {tab==="ejercicios"&& <VpHistorialEjercicios />}
      {tab==="cardio"    && <VpHistorialCardio />}
    </div>
  );
}

function VpHistorialWearjoy() {
  const TIPOS = [
    { id:"fuerza",       label:"FUERZA",  color:"#7AB85A" },
    { id:"crossfit_wod", label:"WOD",     color:"#A07AC9" },
  ];
  const [datos, setDatos]     = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!firebaseOk) { setLoading(false); return; }
    Promise.all(TIPOS.map(t =>
      getDoc(doc(db, vpWearjoyPath(t.id)))
        .then(s => [t.id, s.exists() ? (s.data().sesiones||[]).slice().reverse() : []])
        .catch(() => [t.id, []])
    )).then(pares => { setDatos(Object.fromEntries(pares)); setLoading(false); });
  }, []);

  if (loading) return <div style={{fontSize:11,color:G.textDim,textAlign:"center",padding:20}}>Cargando…</div>;

  const hayAlgo = TIPOS.some(t => (datos[t.id]||[]).length>0);
  if (!hayAlgo) return (
    <div style={{fontSize:11,color:G.textDim,textAlign:"center",padding:20}}>
      Todavía no guardaste ninguna sesión de WearJoy.
    </div>
  );

  return (
    <div>
      {TIPOS.map(t => (datos[t.id]||[]).length>0 && (
        <div key={t.id} style={{marginBottom:14}}>
          <div style={{fontSize:9,color:t.color,letterSpacing:2,marginBottom:6}}>{t.label}</div>
          {datos[t.id].map(s => (
            <div key={s.id} style={{border:`1px solid ${G.border}`,borderRadius:4,padding:"10px",
              background:G.surf,marginBottom:6}}>
              <div style={{fontSize:10,color:G.textDim,marginBottom:6}}>{vpFechaLarga(s.fecha)}</div>
              <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:6}}>
                {[
                  ["Duración",   s.duracion],
                  ["Calorías",   s.caloriasApp!=null ? `${s.caloriasApp} kcal` : null],
                  ["FC prom.",   s.frecuenciaCardiacaPromedio!=null ? `${s.frecuenciaCardiacaPromedio} bpm` : null],
                  ["FC máx.",    s.frecuenciaCardiacaMax!=null ? `${s.frecuenciaCardiacaMax} bpm` : null],
                  ["Ef. aerob.", s.efecto_aerobico!=null ? s.efecto_aerobico : null],
                  ["Ef. anaer.", s.efecto_anaerobico!=null ? s.efecto_anaerobico : null],
                ].filter(([,v])=>v!=null).map(([lbl,val])=>(
                  <div key={lbl}>
                    <div style={{fontSize:8,color:G.textDim}}>{lbl}</div>
                    <div style={{fontSize:12,fontWeight:600,color:G.text}}>{val}</div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function VpHistorialEjercicios() {
  const TODOS = [...VP_EJERCICIOS_CROSSFIT, ...VP_EJERCICIOS_FUERZA]
    .filter((e,i,arr) => arr.findIndex(x=>x.id===e.id)===i)
    .sort((a,b)=>a.label.localeCompare(b.label));
  const [ejercicioId, setEjercicioId] = useState(TODOS[0]?.id || "");
  const [marcas, setMarcas]           = useState([]);
  const [loading, setLoading]         = useState(true);

  useEffect(() => {
    setLoading(true);
    if (!firebaseOk) { setMarcas([]); setLoading(false); return; }
    getDoc(doc(db, vpEjercicioPath(ejercicioId)))
      .then(s => setMarcas(s.exists() ? (s.data().marcas||[]).slice().reverse() : []))
      .catch(() => setMarcas([]))
      .finally(() => setLoading(false));
  }, [ejercicioId]);

  const ejercicio = TODOS.find(e=>e.id===ejercicioId);

  return (
    <div>
      <select value={ejercicioId} onChange={e=>setEjercicioId(e.target.value)}
        style={{...S.inp(false),marginBottom:10,cursor:"pointer"}}>
        {TODOS.map(e => <option key={e.id} value={e.id}>{e.label}</option>)}
      </select>

      {loading ? (
        <div style={{fontSize:11,color:G.textDim,textAlign:"center",padding:20}}>Cargando…</div>
      ) : marcas.length===0 ? (
        <div style={{fontSize:11,color:G.textDim,textAlign:"center",padding:20}}>
          Todavía no hay marcas registradas de {ejercicio?.label}.
        </div>
      ) : (
        marcas.map(m => (
          <div key={m.id} style={{border:`1px solid ${m.esPR?G.gold:G.border}`,borderRadius:4,
            padding:"10px",background:m.esPR?G.goldDim:G.surf,marginBottom:6}}>
            <div style={{display:"flex",justifyContent:"space-between",marginBottom:4}}>
              <span style={{fontSize:10,color:G.textDim}}>{vpFechaLarga(m.fecha)}</span>
              {m.esPR && <span style={{fontSize:10,color:G.gold,fontWeight:700}}>🏆 PR</span>}
            </div>
            <div style={{fontSize:12,color:G.text,marginBottom:m.series?.length?6:0}}>
              {[
                m.kg!=null?`${m.kg} kg`:null,
                m.reps!=null?`${m.reps} reps`:null,
                m.rondas!=null?`${m.rondas} rondas`:null,
                m.tiempo?m.tiempo:null,
              ].filter(Boolean).join(" · ") || "—"}
            </div>
            {m.series?.length>0 && (
              <div style={{display:"flex",flexWrap:"wrap",gap:5}}>
                {m.series.map((s,i)=>(
                  <span key={i} style={{fontSize:9,color:G.textSec,border:`1px solid ${G.border}`,
                    borderRadius:10,padding:"2px 7px"}}>
                    R{s.ronda}: {s.peso}kg
                  </span>
                ))}
              </div>
            )}
            {m.nota && <div style={{fontSize:10,color:G.textDim,marginTop:4,fontStyle:"italic"}}>{m.nota}</div>}
          </div>
        ))
      )}
    </div>
  );
}

function VpHistorialCardio() {
  const [tipo, setTipo]       = useState(VP_TIPOS_CARDIO[0]?.id || "correr");
  const [marcas, setMarcas]   = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    if (!firebaseOk) { setMarcas([]); setLoading(false); return; }
    getDoc(doc(db, vpCardioPath(tipo)))
      .then(s => setMarcas(s.exists() ? (s.data().marcas||[]).slice().reverse() : []))
      .catch(() => setMarcas([]))
      .finally(() => setLoading(false));
  }, [tipo]);

  return (
    <div>
      <div style={{display:"flex",gap:6,marginBottom:10}}>
        {VP_TIPOS_CARDIO.map(t=>(
          <button key={t.id} onClick={()=>setTipo(t.id)}
            style={{flex:1,padding:"8px",fontSize:11,borderRadius:3,cursor:"pointer",
              border:`1px solid ${tipo===t.id?"#4ABFB5":G.border}`,
              background:tipo===t.id?"#4ABFB518":G.surf2,
              color:tipo===t.id?"#4ABFB5":G.textSec,fontWeight:tipo===t.id?600:400}}>
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div style={{fontSize:11,color:G.textDim,textAlign:"center",padding:20}}>Cargando…</div>
      ) : marcas.length===0 ? (
        <div style={{fontSize:11,color:G.textDim,textAlign:"center",padding:20}}>
          Todavía no hay marcas registradas.
        </div>
      ) : (
        marcas.map(m => (
          <div key={m.id} style={{border:`1px solid ${m.esPR?G.gold:G.border}`,borderRadius:4,
            padding:"10px",background:m.esPR?G.goldDim:G.surf,marginBottom:6}}>
            <div style={{display:"flex",justifyContent:"space-between",marginBottom:4}}>
              <span style={{fontSize:10,color:G.textDim}}>{vpFechaLarga(m.fecha)}</span>
              {m.esPR && <span style={{fontSize:10,color:G.gold,fontWeight:700}}>🏆 PR</span>}
            </div>
            <div style={{fontSize:12,color:G.text}}>
              {tipo==="correr"
                ? [
                    m.distanciaKm!=null?`${m.distanciaKm.toFixed(2)} km`:null,
                    m.ritmoPromedio?`Ritmo: ${m.ritmoPromedio}`:null,
                    m.calAjustadas?`${m.calAjustadas} kcal`:null,
                    m.fcPromedio?`FC: ${m.fcPromedio} bpm`:null,
                  ].filter(Boolean).join(" · ")
                : [
                    m.saltos!=null?`${m.saltos.toLocaleString()} saltos`:null,
                    m.calAjustadas?`${m.calAjustadas} kcal`:null,
                    m.fcPromedio?`FC: ${m.fcPromedio} bpm`:null,
                  ].filter(Boolean).join(" · ")}
            </div>
            {m.nota && <div style={{fontSize:10,color:G.textDim,marginTop:4,fontStyle:"italic"}}>{m.nota}</div>}
          </div>
        ))
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// PANTALLA DE LOGROS — Trofeos, hitos con fecha/hora, ramas por categoría
// ═══════════════════════════════════════════════════════════════════════════════
function VpLogrosScreen({ onBack }) {
  const [logros, setLogros] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filtro, setFiltro] = useState("todos");
  const [nuevoTexto, setNuevoTexto] = useState("");
  const [mostrarAgregar, setMostrarAgregar] = useState(false);

  useEffect(() => {
    if (!firebaseOk) { setLoading(false); return; }
    getDoc(doc(db, vpLogrosPath())).then(snap => {
      setLogros(snap.exists() ? (snap.data().items || []).sort((a,b)=>b.fecha-a.fecha) : []);
      setLoading(false);
    }).catch(()=>setLoading(false));
  }, []);

  async function agregarLogroLibre() {
    const texto = nuevoTexto.trim();
    if (!texto) return;
    const logro = {
      id:`${Date.now()}_${Math.random().toString(36).slice(2,6)}`,
      fecha:Date.now(), ejercicioId:null, ejercicioLabel:null,
      tipo:"manual", detalle:texto, manual:true,
    };
    const nuevos = [logro, ...logros];
    setLogros(nuevos);
    setNuevoTexto(""); setMostrarAgregar(false);
    if (firebaseOk) {
      try { await setDoc(doc(db, vpLogrosPath()), { items: nuevos }); } catch(e) {}
    }
  }

  async function eliminarLogro(id) {
    const nuevos = logros.filter(l=>l.id!==id);
    setLogros(nuevos);
    if (firebaseOk) {
      try { await setDoc(doc(db, vpLogrosPath()), { items: nuevos }); } catch(e) {}
    }
  }

  const categorias = [
    { id:"todos",  label:"Todos", emoji:"🏆" },
    { id:"peso",   label:"Peso",  emoji:"🏆" },
    { id:"tiempo", label:"Tiempo",emoji:"⏱️" },
    { id:"reps",   label:"Reps",  emoji:"🔥" },
    { id:"rondas", label:"Rondas",emoji:"🌀" },
    { id:"manual", label:"Personal",emoji:"⭐" },
  ];

  const logrosFiltrados = filtro==="todos" ? logros : logros.filter(l=>l.tipo===filtro);

  // Conteo por categoría para el resumen
  const conteos = {};
  Object.keys(VP_TROFEOS).forEach(k => { conteos[k] = logros.filter(l=>l.tipo===k).length; });

  return (
    <div style={{minHeight:"100vh",background:G.bg,fontFamily:"system-ui,sans-serif",
      padding:"24px 16px 56px",maxWidth:430,margin:"0 auto"}}>

      <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:16}}>
        <button onClick={onBack} style={S.btn(false,false)}>← Pilares</button>
      </div>

      <div style={{textAlign:"center",marginBottom:20}}>
        <div style={{fontSize:30,marginBottom:6}}>🏆</div>
        <div style={{fontSize:14,fontWeight:700,color:G.gold,letterSpacing:2,fontFamily:"'Courier New',monospace"}}>
          MIS TROFEOS
        </div>
        <div style={{fontSize:10,color:G.textDim,marginTop:4,letterSpacing:1}}>
          "NO COMPITO CON NADIE MÁS, SOLO CONMIGO MISMO"
        </div>
      </div>

      {/* Resumen por rama */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:6,marginBottom:16}}>
        {Object.entries(VP_TROFEOS).filter(([k])=>k!=="fe").map(([k,t]) => (
          <div key={k} style={{border:`1px solid ${t.color}33`,borderRadius:4,padding:"10px 6px",
            background:`${t.color}11`,textAlign:"center"}}>
            <div style={{fontSize:18,marginBottom:3}}>{t.emoji}</div>
            <div style={{fontSize:16,fontWeight:700,color:t.color}}>{conteos[k]||0}</div>
            <div style={{fontSize:8,color:G.textDim,letterSpacing:.5,marginTop:2}}>{t.label.toUpperCase()}</div>
          </div>
        ))}
      </div>

      {/* Tabs filtro */}
      <div style={{display:"flex",gap:4,marginBottom:14,overflowX:"auto"}}>
        {categorias.map(c => {
          const active = filtro===c.id;
          return (
            <button key={c.id} onClick={()=>setFiltro(c.id)}
              style={{whiteSpace:"nowrap",padding:"6px 10px",fontSize:11,cursor:"pointer",
                border:`1px solid ${active?G.gold:G.border}`,borderRadius:3,
                background:active?G.goldDim:G.surf2,
                color:active?G.gold:G.textSec,fontWeight:active?600:400}}>
              {c.emoji} {c.label}
            </button>
          );
        })}
      </div>

      {/* Botón agregar logro libre */}
      {!mostrarAgregar ? (
        <button onClick={()=>setMostrarAgregar(true)}
          style={{width:"100%",padding:"10px",marginBottom:14,borderRadius:3,
            border:`1px dashed ${G.border}`,background:"transparent",
            color:G.textSec,fontSize:11,cursor:"pointer"}}>
          + Agregar logro personal (no físico)
        </button>
      ) : (
        <div style={{border:`1px solid ${G.gold}`,borderRadius:4,padding:"10px",marginBottom:14,background:G.surf}}>
          <textarea value={nuevoTexto} onChange={e=>setNuevoTexto(e.target.value)}
            placeholder='Ej: "Hoy recibí el Espíritu Santo, nuevamente bautizado"'
            style={{...S.inp(false),height:60,resize:"none",marginBottom:8}}/>
          <div style={{display:"flex",gap:6}}>
            <button onClick={agregarLogroLibre}
              style={{flex:1,padding:"8px",borderRadius:3,background:G.gold,border:"none",
                color:G.bg,fontSize:11,fontWeight:700,cursor:"pointer"}}>GUARDAR</button>
            <button onClick={()=>{setMostrarAgregar(false);setNuevoTexto("");}}
              style={{flex:1,padding:"8px",borderRadius:3,background:G.surf2,
                border:`1px solid ${G.border}`,color:G.textSec,fontSize:11,cursor:"pointer"}}>CANCELAR</button>
          </div>
        </div>
      )}

      {/* Línea de tiempo de logros */}
      {loading ? (
        <div style={{textAlign:"center",color:G.textDim,fontSize:11,padding:20,letterSpacing:1,
          fontFamily:"'Courier New',monospace"}}>CARGANDO TROFEOS...</div>
      ) : logrosFiltrados.length===0 ? (
        <div style={{textAlign:"center",color:G.textDim,fontSize:12,padding:30}}>
          Todavía no hay trofeos en esta rama.<br/>Cada superación va a quedar registrada aquí.
        </div>
      ) : (
        logrosFiltrados.map(l => {
          const t = VP_TROFEOS[l.tipo] || VP_TROFEOS.manual;
          return (
            <div key={l.id} style={{display:"flex",gap:10,marginBottom:10,
              border:`1px solid ${t.color}33`,borderRadius:4,padding:"12px",background:`${t.color}0d`}}>
              <div style={{fontSize:24,flexShrink:0}}>{t.emoji}</div>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontSize:13,fontWeight:600,color:t.color,marginBottom:2}}>
                  {l.ejercicioLabel || "Logro Personal"}
                  {l.manual && <span style={{fontSize:9,marginLeft:6,color:G.textDim}}>(manual)</span>}
                </div>
                <div style={{fontSize:12,color:G.text,marginBottom:4}}>{l.detalle}</div>
                <div style={{fontSize:10,color:G.textDim,letterSpacing:.5}}>{vpFormatoFechaHora(l.fecha)}</div>
              </div>
              <button onClick={()=>eliminarLogro(l.id)}
                style={{background:"none",border:"none",color:G.textDim,fontSize:14,
                  cursor:"pointer",padding:"0 2px",alignSelf:"flex-start"}}>×</button>
            </div>
          );
        })
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// TUPPERS REALES — los preparados desde Cocina, con sus ingredientes e info exacta
// ═══════════════════════════════════════════════════════════════════════════════
function VpTuppersReales({ consumidosHoy, onConsumir }) {
  const [lotes, setLotes] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!firebaseOk) { setLoading(false); return; }
    getDoc(doc(db, vpTuppersPreparadosPath())).then(snap => {
      setLotes(snap.exists() ? snap.data().items || [] : []);
      setLoading(false);
    }).catch(()=>setLoading(false));
  }, []);

  // Marca un tupper como comido HOY: decrementa el lote global (stock de tuppers
  // preparados) y además registra la nutrición en el día actual, para que la barra
  // de "Total del día" pueda sumarla.
  async function marcarConsumido(lote) {
    const nuevos = lotes.map(l => l.id===lote.id ? { ...l, consumidos: Math.min(l.cantTuppers, l.consumidos+1) } : l);
    setLotes(nuevos);
    if (firebaseOk) {
      try { await setDoc(doc(db, vpTuppersPreparadosPath()), { items: nuevos }); } catch(e) {}
    }
    onConsumir?.({
      id: `${Date.now()}_${Math.random().toString(36).slice(2,6)}`,
      loteId: lote.id, recetaNombre: lote.recetaNombre,
      nutricion: lote.nutricionPorTupper, fecha: Date.now(),
    });
  }

  const fmt = n => n.toLocaleString("es-AR",{minimumFractionDigits:0,maximumFractionDigits:1});
  // Solo mostramos lotes que todavía tienen tuppers disponibles (no consumidos del todo)
  const lotesDisponibles = lotes.filter(l => l.consumidos < l.cantTuppers);

  return (
    <div style={{marginBottom:8}}>
      <div style={{fontSize:9,color:G.gold,letterSpacing:2,marginBottom:8}}>📦 TUPPERS PREPARADOS (DESDE COCINA)</div>

      {/* Tuppers ya comidos hoy */}
      {consumidosHoy && consumidosHoy.length > 0 && (
        <div style={{border:`1px solid #5C8A4A55`,borderRadius:4,padding:"10px 12px",
          background:G.okBg,marginBottom:8}}>
          <div style={{fontSize:9,color:"#7AB85A",letterSpacing:1,marginBottom:6}}>
            ✓ COMIDOS HOY ({consumidosHoy.length})
          </div>
          {consumidosHoy.map(c => (
            <div key={c.id} style={{fontSize:11,color:G.textSec,padding:"2px 0",textTransform:"capitalize"}}>
              {c.recetaNombre} · {fmt(c.nutricion.kcal)} kcal
            </div>
          ))}
        </div>
      )}

      {loading ? null : lotesDisponibles.length===0 ? (
        <div style={{border:`1px dashed ${G.border}`,borderRadius:4,padding:"12px",marginBottom:8,textAlign:"center"}}>
          <div style={{fontSize:10,color:G.textDim}}>
            No hay tuppers preparados disponibles. Cociná una receta en 🍳 Cocina para que aparezcan acá.
          </div>
        </div>
      ) : (
        lotesDisponibles.map(lote => {
          const disponibles = lote.cantTuppers - lote.consumidos;
          return (
            <div key={lote.id} style={{border:`1px solid ${G.goldMid}`,borderRadius:4,
              padding:"12px",background:G.goldDim,marginBottom:6}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:6}}>
                <div style={{fontSize:13,fontWeight:600,color:G.text,textTransform:"capitalize"}}>{lote.recetaNombre}</div>
                <div style={{fontSize:11,fontWeight:700,color:G.gold}}>{disponibles} {lote.origen==="preparar" ? `porcion${disponibles!==1?"es":""}` : "disp."}</div>
              </div>
              <div style={{display:"flex",gap:10,fontSize:10,color:G.textSec,marginBottom:8}}>
                <span>{fmt(lote.nutricionPorTupper.kcal)} kcal</span>
                <span>{fmt(lote.nutricionPorTupper.prot)}g prot</span>
                <span>{fmt(lote.nutricionPorTupper.carbs)}g carb</span>
                <span>{fmt(lote.nutricionPorTupper.grasas)}g grasa</span>
              </div>
              <div style={{fontSize:10,color:G.textDim,marginBottom:8}}>
                {lote.ingredientesPorTupper.map((ing,i)=>(
                  <span key={i}>
                    {ing.nombre} {fmt(ing.cantidad)}{ing.unidad==="g" ? " g" : ing.unidad==="cda" ? " cda" : VP_UNIDADES.find(u=>u.id===ing.unidad)?.label}
                    {i<lote.ingredientesPorTupper.length-1?" · ":""}
                  </span>
                ))}
              </div>
              <button onClick={()=>marcarConsumido(lote)}
                style={{width:"100%",padding:"7px",borderRadius:3,background:G.gold,
                  border:"none",color:G.bg,fontSize:11,fontWeight:700,cursor:"pointer"}}>
                {lote.origen==="preparar" ? "✓ ME SERVÍ UNA PORCIÓN" : "✓ COMÍ ESTE TUPPER"}
              </button>
            </div>
          );
        })
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// REGISTRO DIARIO DE UN PILAR
// ═══════════════════════════════════════════════════════════════════════════════
function VpPilarDia({ pilar, datos, onChange, onAbrirCocina, onAbrirPreparar, onAbrirStock, onAbrirTablaNutricional, onAbrirCalculadoraObjetivo, onAbrirHistorialFitness }) {
  const [habitos, setHabitos] = useState(datos?.habitos || {});
  const [nota, setNota]       = useState(datos?.nota || "");
  // fitness extras
  const [tipoDia,  setTipoDia]  = useState(datos?.tipoDia || "entreno");
  const [peso,     setPeso]     = useState(datos?.peso || "");
  const [cintura,  setCintura]  = useState(datos?.cintura || "");
  const [wod,      setWod]      = useState(datos?.wod || "");
  const [ejercicioIdWod,    setEjercicioIdWod]    = useState(VP_EJERCICIOS_CROSSFIT[0]?.id || "");
  const [ejercicioIdFuerza, setEjercicioIdFuerza] = useState(VP_EJERCICIOS_FUERZA_EXT[0]?.id || "");
  // nutrición extras — tuppers reales comidos HOY (no plantilla, vienen de Cocina)
  const [tuppersConsumidos, setTuppersConsumidos] = useState(datos?.tuppersConsumidos || []);
  // trading extras
  const [resultadoUSD, setResultadoUSD] = useState(datos?.resultadoUSD || "");
  const [equityCuenta, setEquityCuenta] = useState(datos?.equityCuenta || "");
  const [cantOperaciones, setCantOperaciones] = useState(datos?.cantOperaciones || "");
  // control de sincronización — evita pisar datos reales con un guardado prematuro
  const [listo, setListo] = useState(false);
  const datosRef = useRef(null);

  // Si "datos" llega o cambia desde afuera (ej: Firebase respondió después del montaje),
  // sincronizamos el estado local. Comparamos por CONTENIDO (no por referencia), porque
  // el padre recrea el objeto "datos" en cada guardado — si comparáramos por referencia,
  // cada tecla escrita generaría un loop infinito: guardar → nueva referencia → re-sync → re-guardar.
  const datosStr = JSON.stringify(datos);
  useEffect(() => {
    if (datosStr !== datosRef.current) {
      datosRef.current = datosStr;
      setHabitos(datos?.habitos || {});
      setNota(datos?.nota || "");
      setTipoDia(datos?.tipoDia || "entreno");
      setPeso(datos?.peso || "");
      setCintura(datos?.cintura || "");
      setWod(datos?.wod || "");
      setTuppersConsumidos(datos?.tuppersConsumidos || []);
      setResultadoUSD(datos?.resultadoUSD || "");
      setEquityCuenta(datos?.equityCuenta || "");
      setCantOperaciones(datos?.cantOperaciones || "");
      setListo(true);
    }
  }, [datosStr]);

  useEffect(() => {
    if (!listo) return; // no guardar hasta que el estado esté sincronizado con datos reales
    const payload = { habitos, nota };
    if (pilar.esFitness) Object.assign(payload, { tipoDia, peso, cintura, wod });
    if (pilar.esNutricion) Object.assign(payload, { tuppersConsumidos });
    if (pilar.esTrading) Object.assign(payload, { resultadoUSD, equityCuenta, cantOperaciones });
    // Evitamos guardar si el payload es idéntico a lo que ya está sincronizado —
    // esto corta el loop en su origen: no disparamos onChange si no hay cambio real.
    const payloadStr = JSON.stringify(payload);
    if (payloadStr === datosRef.current) return;
    datosRef.current = payloadStr;
    onChange(payload);
  }, [listo, habitos, nota, tipoDia, peso, cintura, wod, tuppersConsumidos, resultadoUSD, equityCuenta, cantOperaciones]);

  function toggleH(id) { setHabitos(p => ({ ...p, [id]: !p[id] })); }

  function registrarConsumo(consumo) {
    setTuppersConsumidos(prev => [...prev, consumo]);
  }

  const completados = pilar.habitos.filter(h => habitos[h.id]).length;
  const pct = Math.round((completados / pilar.habitos.length) * 100);
  const c = pilar.color;

  // Total real del día — suma exactamente lo que el sistema sabe que comiste,
  // según los lotes reales preparados en Cocina (cada tupper marcado como "comido" hoy).
  const totalDia = pilar.esNutricion ? tuppersConsumidos.reduce((acc, t) => ({
    kcal:   acc.kcal   + (t.nutricion?.kcal   || 0),
    carbs:  acc.carbs  + (t.nutricion?.carbs  || 0),
    prot:   acc.prot   + (t.nutricion?.prot   || 0),
    grasas: acc.grasas + (t.nutricion?.grasas || 0),
  }), { kcal:0, carbs:0, prot:0, grasas:0 }) : null;

  return (
    <div>
      {/* Progreso del pilar */}
      <div style={{borderRadius:4,padding:"14px",background:c.bg,
        border:`1px solid ${c.border}55`,marginBottom:8}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
          <div style={{fontSize:12,fontWeight:600,color:c.text,letterSpacing:1,fontFamily:"system-ui,sans-serif"}}>
            {c.emoji} {pilar.label.toUpperCase()}
          </div>
          <div style={{fontSize:18,fontWeight:700,color:c.text}}>{pct}%</div>
        </div>
        <div style={{height:4,background:"#ffffff10",borderRadius:2,overflow:"hidden"}}>
          <div style={{height:4,width:`${pct}%`,background:c.dot,borderRadius:2,transition:"width .3s",
            boxShadow:`0 0 6px ${c.dot}`}}/>
        </div>
        <div style={{fontSize:11,color:c.text,marginTop:6,opacity:.75,fontFamily:"system-ui,sans-serif"}}>
          {completados} de {pilar.habitos.length} hábitos completados
        </div>
      </div>

      {/* Hábitos */}
      <div style={{border:`1px solid ${G.border}`,borderRadius:4,padding:"12px",background:G.surf,marginBottom:8}}>
        <div style={{fontSize:9,color:G.gold,letterSpacing:2,marginBottom:8}}>HÁBITOS DEL DÍA</div>
        {pilar.habitos.map(h => (
          <div key={h.id} onClick={() => toggleH(h.id)}
            style={{display:"flex",alignItems:"center",gap:10,padding:"10px",
              border:`1px solid ${habitos[h.id]?c.border:G.border}`,
              borderRadius:3,marginBottom:5,cursor:"pointer",
              background:habitos[h.id]?c.bg:G.surf2}}>
            <div style={{width:18,height:18,borderRadius:2,flexShrink:0,display:"flex",
              alignItems:"center",justifyContent:"center",fontSize:11,
              border:`1.5px solid ${habitos[h.id]?c.dot:G.textDim}`,
              background:habitos[h.id]?c.dot:"transparent",color:G.bg,fontWeight:700}}>
              {habitos[h.id]&&"✓"}
            </div>
            <span style={{fontSize:12,color:habitos[h.id]?c.text:G.textSec,lineHeight:1.4,
              fontFamily:"system-ui,sans-serif"}}>
              {h.label}
            </span>
          </div>
        ))}
      </div>

      {/* Nota del día */}
      <div style={{border:`1px solid ${G.border}`,borderRadius:4,padding:"12px",background:G.surf,marginBottom:8}}>
        <div style={{fontSize:9,color:G.gold,letterSpacing:2,marginBottom:6}}>{pilar.notaLabel.toUpperCase()}</div>
        <textarea value={nota} onChange={e=>setNota(e.target.value)}
          placeholder="Escribí tu nota del día..."
          style={{...S.inp(false),height:72,resize:"none",fontFamily:"system-ui,sans-serif"}}/>
      </div>

      {/* Notas persistentes — biblioteca de recordatorios del pilar, no se pisan entre días */}
      <VpNotasPilar pilar={pilar} />

      {/* ── TRADING EXTRA ───────────────────────────────────────────────────── */}
      {pilar.esTrading && (
        <>
          <div style={{border:`1px solid ${G.border}`,borderRadius:4,padding:"12px",background:G.surf,marginBottom:8}}>
            <div style={{fontSize:9,color:G.gold,letterSpacing:2,marginBottom:8}}>RESULTADO DEL DÍA</div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:8}}>
              <div>
                <div style={{fontSize:10,color:G.textSec,marginBottom:4,fontFamily:"system-ui,sans-serif"}}>Resultado (USD)</div>
                <input type="number" step="0.01" value={resultadoUSD}
                  onChange={e=>setResultadoUSD(e.target.value)}
                  placeholder="+0.00 / -0.00"
                  style={{...S.inp(false),textAlign:"center",fontWeight:600,
                    color: resultadoUSD==="" ? G.text : parseFloat(resultadoUSD)>=0 ? "#7AB85A" : "#C9724C"}}/>
              </div>
              <div>
                <div style={{fontSize:10,color:G.textSec,marginBottom:4,fontFamily:"system-ui,sans-serif"}}>Operaciones</div>
                <input type="number" value={cantOperaciones}
                  onChange={e=>setCantOperaciones(e.target.value)}
                  placeholder="0"
                  style={{...S.inp(false),textAlign:"center",fontWeight:600}}/>
              </div>
            </div>
            <div>
              <div style={{fontSize:10,color:G.textSec,marginBottom:4,fontFamily:"system-ui,sans-serif"}}>
                Equity de la cuenta hoy (USD) — saldo total al cierre
              </div>
              <input type="number" step="0.01" value={equityCuenta}
                onChange={e=>setEquityCuenta(e.target.value)}
                placeholder="Ej: 10250.00"
                style={{...S.inp(false),textAlign:"center",fontSize:16,fontWeight:700,color:G.gold}}/>
              <div style={{fontSize:10,color:G.textDim,marginTop:5,fontFamily:"system-ui,sans-serif"}}>
                Registrarlo todos los días construye tu curva de equity en el resumen mensual
              </div>
            </div>
          </div>
        </>
      )}

      {/* ── FITNESS EXTRA ───────────────────────────────────────────────────── */}
      {pilar.esFitness && (
        <>
          {onAbrirHistorialFitness && (
            <button onClick={onAbrirHistorialFitness}
              style={{width:"100%",padding:"10px",borderRadius:4,marginBottom:8,
                border:`1px solid ${G.gold}`,background:G.goldDim,color:G.gold,
                fontSize:11,fontWeight:700,letterSpacing:1,cursor:"pointer",
                fontFamily:"system-ui,sans-serif"}}>
              📊 VER HISTORIAL Y REGISTROS
            </button>
          )}

          {/* Tipo de día */}
          <div style={{border:`1px solid ${G.border}`,borderRadius:4,padding:"12px",background:G.surf,marginBottom:8}}>
            <div style={{fontSize:9,color:G.gold,letterSpacing:2,marginBottom:6}}>TIPO DE DÍA</div>
            <div style={{display:"flex",gap:6}}>
              {[["entreno","🏋️ Entreno"],["descanso","😴 Descanso"]].map(([id,lbl])=>(
                <button key={id} onClick={()=>setTipoDia(id)}
                  style={{flex:1,padding:"8px",fontSize:12,borderRadius:3,cursor:"pointer",
                    border:`1px solid ${tipoDia===id?c.border:G.border}`,
                    background:tipoDia===id?c.bg:G.surf2,
                    color:tipoDia===id?c.text:G.textSec,fontWeight:tipoDia===id?600:400,
                    fontFamily:"system-ui,sans-serif"}}>
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {/* WOD — descripción libre + registro estructurado */}
          {tipoDia==="entreno"&&(
            <>
              <div style={{border:`1px solid ${G.border}`,borderRadius:4,padding:"12px",background:G.surf,marginBottom:8}}>
                <div style={{fontSize:9,color:G.gold,letterSpacing:2,marginBottom:6}}>WOD DEL DÍA</div>
                <textarea value={wod} onChange={e=>setWod(e.target.value)}
                  placeholder="Ej: Fran 21-15-9 Thruster/Pull-up · RX"
                  style={{...S.inp(false),height:52,resize:"none",fontFamily:"system-ui,sans-serif"}}/>
              </div>

              {/* ── Importar rutina desde foto de la pizarra — alimenta ambos bloques ── */}
              <VpImportarRutinaFoto
                onSeleccionarFuerza={setEjercicioIdFuerza}
                onSeleccionarWod={setEjercicioIdWod}
              />

              {/* ── Fuerza (EMOM/weightlifting): rutina + peso por ronda arriba, WearJoy abajo ── */}
              <div style={{border:`1px solid #7AB85A44`,borderRadius:4,padding:"12px",background:"#001a0f",marginBottom:8}}>
                <div style={{fontSize:9,color:"#7AB85A",letterSpacing:2,marginBottom:8}}>FUERZA — RUTINA</div>
                <VpRegistroEjercicio baseEjercicios={VP_EJERCICIOS_FUERZA_EXT}
                  ejercicioIdControlado={ejercicioIdFuerza} onEjercicioIdChange={setEjercicioIdFuerza} />
                <div style={{fontSize:8,color:G.textDim,letterSpacing:1,margin:"4px 0"}}>DATOS WEARJOY</div>
                <VpWearjoyEntrenamiento tipo="fuerza" />
              </div>

              {/* ── WOD (metcon/AMRAP): rutina + peso por ronda arriba, WearJoy abajo ── */}
              <div style={{border:`1px solid #A07AC944`,borderRadius:4,padding:"12px",background:"#0a001a",marginBottom:8}}>
                <div style={{fontSize:9,color:"#A07AC9",letterSpacing:2,marginBottom:8}}>WOD — CROSSFIT</div>
                <VpRegistroEjercicio baseEjercicios={VP_EJERCICIOS_CROSSFIT}
                  ejercicioIdControlado={ejercicioIdWod} onEjercicioIdChange={setEjercicioIdWod} />
                <div style={{fontSize:8,color:G.textDim,letterSpacing:1,margin:"4px 0"}}>DATOS WEARJOY</div>
                <VpWearjoyEntrenamiento tipo="crossfit_wod" />
              </div>

              {/* ── Cardio: correr + soga con import WearJoy y PRs ── */}
              <VpRegistroCardio pesoDefault={parseFloat(peso) || 86.5} />
            </>
          )}

          {/* Peso */}
          <div style={{border:`1px solid ${G.border}`,borderRadius:4,padding:"12px",background:G.surf,marginBottom:8}}>
            <div style={{fontSize:9,color:G.gold,letterSpacing:2,marginBottom:6}}>PESO CORPORAL HOY (KG)</div>
            <input type="number" step="0.1" value={peso} onChange={e=>setPeso(e.target.value)}
              placeholder="95.0"
              style={{...S.inp(false),fontSize:18,textAlign:"center",fontWeight:600,color:G.gold}}/>
            <div style={{fontSize:10,color:G.textDim,marginTop:6,fontFamily:"system-ui,sans-serif"}}>
              Registrá en ayunas, mismo horario siempre
            </div>
          </div>

          {/* Cintura */}
          <div style={{border:`1px solid ${G.border}`,borderRadius:4,padding:"12px",background:G.surf,marginBottom:8}}>
            <div style={{fontSize:9,color:G.gold,letterSpacing:2,marginBottom:6}}>CINTURA HOY (CM)</div>
            <input type="number" step="0.1" value={cintura} onChange={e=>setCintura(e.target.value)}
              placeholder="90.0"
              style={{...S.inp(false),fontSize:18,textAlign:"center",fontWeight:600,color:G.gold}}/>
            <div style={{fontSize:10,color:G.textDim,marginTop:6,fontFamily:"system-ui,sans-serif"}}>
              Altura del ombligo, relajado, sin meter panza · ayunas, mismo horario
            </div>
          </div>

          {/* Referencia cintura · peso · % grasa */}
          <VpTablaReferenciaCorporal cinturaActual={cintura} pesoActual={peso} />
        </>
      )}

      {/* ── NUTRICIÓN EXTRA ─────────────────────────────────────────────────── */}
      {pilar.esNutricion && (
        <>
          {/* Flujo principal: compra → cocción → gramos cocidos por tupper */}
          {onAbrirPreparar && (
            <button onClick={()=>onAbrirPreparar()}
              style={{width:"100%",padding:"14px 8px",borderRadius:4,marginBottom:8,
                border:"none",background:G.gold,color:G.bg,fontSize:12,fontWeight:800,letterSpacing:1,cursor:"pointer",
                touchAction:"manipulation",WebkitTapHighlightColor:"transparent"}}>
              🍱 COCINA Y PORCIONES (compra → cocción → cuánto servirte)
            </button>
          )}
          {/* Accesos a Cocina / Recetas / Stock / Tabla nutricional */}
          <div style={{display:"flex",gap:6,marginBottom:8}}>
            <button onClick={()=>onAbrirCocina?.()}
              style={{flex:1,padding:"10px 4px",borderRadius:3,
                border:`1px solid ${G.border}`,background:G.surf,
                color:G.textSec,fontSize:10,fontWeight:600,cursor:"pointer",
                touchAction:"manipulation",WebkitTapHighlightColor:"transparent"}}>
              🍳 COCINA
            </button>
            <button onClick={()=>onAbrirStock?.()}
              style={{flex:1,padding:"10px 4px",borderRadius:3,
                border:`1px solid ${G.border}`,background:G.surf,
                color:G.textSec,fontSize:10,fontWeight:600,cursor:"pointer",
                touchAction:"manipulation",WebkitTapHighlightColor:"transparent"}}>
              📦 STOCK
            </button>
            <button onClick={()=>onAbrirTablaNutricional?.()}
              style={{flex:1,padding:"10px 4px",borderRadius:3,
                border:`1px solid ${G.border}`,background:G.surf,
                color:G.textSec,fontSize:10,fontWeight:600,cursor:"pointer",
                touchAction:"manipulation",WebkitTapHighlightColor:"transparent"}}>
              📊 TABLA
            </button>
          </div>
          <div style={{marginBottom:8}}>
            <button onClick={()=>onAbrirCalculadoraObjetivo?.()}
              style={{width:"100%",padding:"10px 4px",borderRadius:3,
                border:`1px solid ${G.goldMid}`,background:G.goldDim,
                color:G.gold,fontSize:10,fontWeight:600,cursor:"pointer",
                touchAction:"manipulation",WebkitTapHighlightColor:"transparent"}}>
              🎯 CALCULADORA DE OBJETIVO (crudo → tuppers)
            </button>
          </div>

          {/* Tuppers reales preparados desde Cocina — única fuente de info de comidas */}
          <VpTuppersReales consumidosHoy={tuppersConsumidos} onConsumir={registrarConsumo} />

          {/* Totales del día — suma real: tuppers comidos hoy */}
          <div style={{border:`1px solid ${G.border}`,borderRadius:4,padding:"12px",background:G.surf2,marginBottom:8}}>
            <div style={{fontSize:9,color:G.gold,letterSpacing:2,marginBottom:8}}>TOTAL DEL DÍA</div>
            {[
              ["Proteína",  totalDia.prot,   185,  "g",   G.gold],
              ["Grasas",    totalDia.grasas, 80,   "g",   "#7AB85A"],
              ["Carbohidratos", totalDia.carbs, 235, "g", "#6FA3D4"],
              ["Calorías",  totalDia.kcal,   2450, " kcal","#A07AC9"],
            ].map(([lbl,val,obj,unidad,col])=>(
              <div key={lbl} style={{marginBottom:8}}>
                <div style={{display:"flex",justifyContent:"space-between",fontSize:11,color:G.textSec,marginBottom:3,fontFamily:"system-ui,sans-serif"}}>
                  <span>{lbl}</span>
                  <span style={{fontWeight:500,color:G.text}}>{Math.round(val)}{unidad} / {obj}{unidad}</span>
                </div>
                <div style={{height:4,background:"#ffffff08",borderRadius:2,overflow:"hidden"}}>
                  <div style={{height:4,width:`${Math.min(100,Math.round(val/obj*100))}%`,background:col,borderRadius:2,boxShadow:`0 0 6px ${col}`}}/>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// DÍA COMPLETO — todos los pilares con tabs
// ═══════════════════════════════════════════════════════════════════════════════
function VpDayView({ mesId, wIdx, dIdx, pilarInicial, onBack, onAbrirCocina, onAbrirPreparar, onAbrirStock, onAbrirTablaNutricional, onAbrirCalculadoraObjetivo, onAbrirHistorialFitness }) {
  const [pilarActivo, setPilarActivo] = useState(pilarInicial || "fe");
  const [datos, setDatos]             = useState({});
  const [loading, setLoading]         = useState(true);
  const [saveStatus, setSaveStatus]   = useState("idle");
  const path = vpDayPath(mesId, wIdx, dIdx);

  useEffect(() => {
    if (!firebaseOk) { setLoading(false); return; }
    getDoc(doc(db, path)).then(snap => {
      setDatos(snap.exists() ? snap.data().pilares || {} : {});
      setLoading(false);
    });
  }, [path]);

  async function guardar(pilarId, nuevoDato) {
    const updated = { ...datos, [pilarId]: nuevoDato };
    setDatos(updated);
    if (!firebaseOk) return;
    setSaveStatus("saving");
    try {
      await setDoc(doc(db, path), { pilares: updated }, { merge: true });
      setSaveStatus("saved");
      setTimeout(() => setSaveStatus("idle"), 2000);
    } catch(e) { setSaveStatus("error"); }
  }

  // Score general
  const scoreTotal = VP_PILARES.reduce((acc, p) => {
    const h = datos[p.id]?.habitos || {};
    return acc + p.habitos.filter(hab => h[hab.id]).length;
  }, 0);
  const totalHabs = VP_PILARES.reduce((acc, p) => acc + p.habitos.length, 0);

  if (loading) return <div style={{padding:20,textAlign:"center",color:G.textSec,fontFamily:"'Courier New',monospace",fontSize:11,letterSpacing:1}}>CARGANDO REGISTROS...</div>;

  const pilar = VP_PILARES.find(p => p.id === pilarActivo);

  return (
    <div>
      {/* Mini header */}
      <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:8}}>
        <button onClick={onBack} style={S.btn(false,false)}>← Semana</button>
        <div style={{flex:1}}>
          <div style={{fontSize:13,fontWeight:600,color:G.text,fontFamily:"system-ui,sans-serif"}}>{DIAS[dIdx]}</div>
          <div style={{fontSize:11,color:G.textSec,fontFamily:"system-ui,sans-serif"}}>{scoreTotal}/{totalHabs} hábitos</div>
        </div>
        <span style={{fontSize:10,padding:"3px 8px",borderRadius:3,letterSpacing:1,
          background:saveStatus==="saving"?G.goldDim:saveStatus==="saved"?G.okBg:G.surf2,
          color:saveStatus==="saving"?G.gold:saveStatus==="saved"?"#7AB85A":G.textDim,
          border:`1px solid ${G.border}`}}>
          {saveStatus==="saving"?"GUARDANDO…":saveStatus==="saved"?"✓ GUARDADO":"AUTO"}
        </span>
      </div>

      {/* Barra general */}
      <div style={{height:3,background:"#ffffff08",borderRadius:2,overflow:"hidden",marginBottom:8}}>
        <div style={{height:3,background:G.gold,
          width:`${Math.round((scoreTotal/totalHabs)*100)}%`,borderRadius:2,transition:"width .3s",
          boxShadow:`0 0 6px ${G.gold}`}}/>
      </div>

      {/* Tabs de pilares */}
      <div style={{display:"flex",overflowX:"auto",gap:3,scrollbarWidth:"none",marginBottom:8}}>
        {VP_PILARES.map(p => {
          const h = datos[p.id]?.habitos || {};
          const comp = p.habitos.filter(hab => h[hab.id]).length;
          const active = pilarActivo === p.id;
          return (
            <button key={p.id} onClick={() => setPilarActivo(p.id)}
              style={{whiteSpace:"nowrap",padding:"6px 10px",fontSize:11,cursor:"pointer",
                border:`1px solid ${active?p.color.border:G.border}`,
                borderBottom:active?`1px solid ${G.surf}`:"none",borderRadius:"4px 4px 0 0",
                background:active?G.surf:G.bg,
                color:active?p.color.text:G.textSec,fontWeight:active?600:400,
                fontFamily:"system-ui,sans-serif"}}>
              {p.color.emoji}
              {comp > 0 && (
                <span style={{marginLeft:4,fontSize:9,background:p.color.bg,
                  color:p.color.text,borderRadius:2,padding:"1px 4px",border:`1px solid ${p.color.border}33`}}>
                  {comp}/{p.habitos.length}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Contenido */}
      {pilar && (
        <VpPilarDia
          pilar={pilar}
          datos={datos[pilarActivo]}
          onChange={d => guardar(pilarActivo, d)}
          onAbrirCocina={onAbrirCocina}
          onAbrirPreparar={onAbrirPreparar}
          onAbrirStock={onAbrirStock}
          onAbrirTablaNutricional={onAbrirTablaNutricional}
          onAbrirCalculadoraObjetivo={onAbrirCalculadoraObjetivo}
          onAbrirHistorialFitness={onAbrirHistorialFitness}
        />
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// SEMANA VIEW — grilla de 7 días + tab resumen
// ═══════════════════════════════════════════════════════════════════════════════
function VpWeekView({ mesId, wIdx, pilarInicial, onDaySelect, onBack }) {
  const [tab, setTab] = useState("dias");
  const [scores, setScores] = useState({});

  useEffect(() => {
    if (!firebaseOk) return;
    Promise.all(
      DIAS.map((_, di) =>
        getDoc(doc(db, vpDayPath(mesId, wIdx, di))).then(snap => {
          if (!snap.exists()) return { di, score: 0, total: 0 };
          const pilares = snap.data().pilares || {};
          const score = VP_PILARES.reduce((acc, p) => {
            const h = pilares[p.id]?.habitos || {};
            return acc + p.habitos.filter(hab => h[hab.id]).length;
          }, 0);
          const total = VP_PILARES.reduce((acc, p) => acc + p.habitos.length, 0);
          return { di, score, total };
        })
      )
    ).then(results => {
      const s = {};
      results.forEach(r => { s[r.di] = { score: r.score, total: r.total }; });
      setScores(s);
    });
  }, [mesId, wIdx]);

  return (
    <div>
      <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:10}}>
        <button onClick={onBack} style={S.btn(false,false)}>← Mes</button>
        <span style={{fontSize:13,fontWeight:600,color:G.text,letterSpacing:1,flex:1,fontFamily:"system-ui,sans-serif"}}>
          SEMANA {wIdx+1}
        </span>
      </div>

      {/* Tabs */}
      <div style={{display:"flex",gap:6,marginBottom:10}}>
        {[["dias","📋 Días"],["resumen","📊 Resumen"]].map(([id,lbl])=>(
          <button key={id} onClick={()=>setTab(id)} style={{flex:1,...S.btn(tab===id,false),textAlign:"center"}}>
            {lbl}
          </button>
        ))}
      </div>

      {tab==="dias" ? (
        <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
          {DIAS.map((dia, di) => {
            const sc = scores[di];
            const pct = sc && sc.total > 0 ? Math.round((sc.score/sc.total)*100) : 0;
            const color = pct===0?G.textDim:pct<50?"#C9724C":pct<80?G.gold:G.ok;
            return (
              <div key={di} onClick={() => onDaySelect(di)}
                style={{border:`1px solid ${G.border}`,borderRadius:4,padding:"12px",
                  background:G.surf,cursor:"pointer"}}>
                <div style={{fontSize:12,fontWeight:600,color:G.text,marginBottom:6,fontFamily:"system-ui,sans-serif"}}>{dia}</div>
                {sc && sc.total > 0 ? (
                  <>
                    <div style={{height:3,background:"#ffffff08",borderRadius:2,overflow:"hidden",marginBottom:5}}>
                      <div style={{height:3,width:`${pct}%`,background:color,borderRadius:2,boxShadow:`0 0 5px ${color}`}}/>
                    </div>
                    <div style={{fontSize:10,color,fontFamily:"system-ui,sans-serif"}}>
                      {sc.score}/{sc.total} hábitos · {pct}%
                    </div>
                  </>
                ) : (
                  <div style={{fontSize:10,color:G.textDim,fontFamily:"system-ui,sans-serif"}}>Sin registros →</div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <VpResumenSemanal mesId={mesId} wIdx={wIdx} />
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// RESUMEN SEMANAL
// ═══════════════════════════════════════════════════════════════════════════════
function VpResumenSemanal({ mesId, wIdx }) {
  const [diasData, setDiasData] = useState({});
  const [loading, setLoading]   = useState(true);

  useEffect(() => {
    if (!firebaseOk) { setLoading(false); return; }
    Promise.all(
      DIAS.map((_, di) =>
        getDoc(doc(db, vpDayPath(mesId, wIdx, di)))
          .then(snap => ({ di, data: snap.exists() ? snap.data().pilares || {} : null }))
      )
    ).then(results => {
      const d = {};
      results.forEach(r => { if (r.data) d[r.di] = r.data; });
      setDiasData(d);
      setLoading(false);
    });
  }, [mesId, wIdx]);

  if (loading) return <div style={{padding:20,textAlign:"center",color:G.textSec,fontFamily:"'Courier New',monospace",fontSize:11,letterSpacing:1}}>CARGANDO RESUMEN...</div>;

  return (
    <div>
      <div style={{fontSize:9,color:G.gold,letterSpacing:2,marginBottom:12}}>RESUMEN SEMANAL POR PILAR</div>
      {VP_PILARES.map(p => {
        const c = p.color;
        let total = 0, logrado = 0, diasCon = 0;
        DIAS.forEach((_, di) => {
          const d = diasData[di];
          if (!d) return;
          diasCon++;
          const h = d[p.id]?.habitos || {};
          logrado += p.habitos.filter(hab => h[hab.id]).length;
          total   += p.habitos.length;
        });
        const pct = total > 0 ? Math.round((logrado/total)*100) : 0;
        const color = pct===0?G.textDim:pct<50?"#C9724C":pct<80?G.gold:G.ok;
        return (
          <div key={p.id} style={{border:`1px solid ${c.border}44`,borderRadius:4,
            padding:"12px",background:c.bg,marginBottom:8}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
              <div style={{fontSize:12,fontWeight:600,color:c.text,letterSpacing:1,fontFamily:"system-ui,sans-serif"}}>{c.emoji} {p.label.toUpperCase()}</div>
              <div style={{fontSize:16,fontWeight:700,color}}>{pct}%</div>
            </div>
            <div style={{height:4,background:"#ffffff08",borderRadius:2,overflow:"hidden",marginBottom:6}}>
              <div style={{height:4,width:`${pct}%`,background:c.dot,borderRadius:2,boxShadow:`0 0 6px ${c.dot}`}}/>
            </div>
            <div style={{fontSize:11,color:c.text,opacity:.75,fontFamily:"system-ui,sans-serif"}}>
              {logrado}/{total} hábitos completados · {diasCon} días registrados
            </div>
          </div>
        );
      })}

      {/* Peso semanal fitness */}
      {Object.keys(diasData).length > 0 && (() => {
        const pesos = DIAS.map((_, di) =>
          diasData[di]?.fitness?.peso ? parseFloat(diasData[di].fitness.peso) : null
        ).filter(Boolean);
        if (pesos.length === 0) return null;
        const promedio = (pesos.reduce((a,b)=>a+b,0)/pesos.length).toFixed(1);
        return (
          <div style={{border:"1px solid #C9724C44",borderRadius:4,padding:"12px",
            background:"#1a0500",marginBottom:8}}>
            <div style={{fontSize:12,fontWeight:600,color:"#C9724C",marginBottom:8,letterSpacing:1,fontFamily:"system-ui,sans-serif"}}>
              ⚖️ PESO CORPORAL — SEMANA
            </div>
            <div style={{display:"flex",gap:4,flexWrap:"wrap"}}>
              {DIAS.map((dia, di) => {
                const p = diasData[di]?.fitness?.peso;
                return p ? (
                  <div key={di} style={{fontSize:11,padding:"4px 8px",background:G.surf2,
                    border:"1px solid #C9724C44",borderRadius:3,color:"#C9724C",fontFamily:"system-ui,sans-serif"}}>
                    {dia.slice(0,3)}: <strong>{p}kg</strong>
                  </div>
                ) : null;
              })}
            </div>
            <div style={{fontSize:12,color:"#C9724C",fontWeight:600,marginTop:8,fontFamily:"system-ui,sans-serif"}}>
              Promedio: {promedio} kg
            </div>
          </div>
        );
      })()}

      {/* Cintura semanal fitness */}
      {Object.keys(diasData).length > 0 && (() => {
        const cinturas = DIAS.map((_, di) =>
          diasData[di]?.fitness?.cintura ? parseFloat(diasData[di].fitness.cintura) : null
        ).filter(Boolean);
        if (cinturas.length === 0) return null;
        const promedio = (cinturas.reduce((a,b)=>a+b,0)/cinturas.length).toFixed(1);
        return (
          <div style={{border:"1px solid #6FA3D444",borderRadius:4,padding:"12px",
            background:"#04121a",marginBottom:8}}>
            <div style={{fontSize:12,fontWeight:600,color:"#6FA3D4",marginBottom:8,letterSpacing:1,fontFamily:"system-ui,sans-serif"}}>
              📏 CINTURA — SEMANA
            </div>
            <div style={{display:"flex",gap:4,flexWrap:"wrap"}}>
              {DIAS.map((dia, di) => {
                const cm = diasData[di]?.fitness?.cintura;
                return cm ? (
                  <div key={di} style={{fontSize:11,padding:"4px 8px",background:G.surf2,
                    border:"1px solid #6FA3D444",borderRadius:3,color:"#6FA3D4",fontFamily:"system-ui,sans-serif"}}>
                    {dia.slice(0,3)}: <strong>{cm}cm</strong>
                  </div>
                ) : null;
              })}
            </div>
            <div style={{fontSize:12,color:"#6FA3D4",fontWeight:600,marginTop:8,fontFamily:"system-ui,sans-serif"}}>
              Promedio: {promedio} cm
            </div>
          </div>
        );
      })()}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// MES VIEW — 4 semanas
// ═══════════════════════════════════════════════════════════════════════════════
function VpMonthView({ mesId, mesLabel, onWeekSelect }) {
  const [scores, setScores] = useState({});

  useEffect(() => {
    if (!firebaseOk) return;
    Promise.all(
      [0,1,2,3].flatMap(wi =>
        DIAS.map((_, di) =>
          getDoc(doc(db, vpDayPath(mesId, wi, di))).then(snap => {
            if (!snap.exists()) return { wi, di, score:0, total:0 };
            const pilares = snap.data().pilares || {};
            const score = VP_PILARES.reduce((acc,p)=>{
              const h = pilares[p.id]?.habitos||{};
              return acc + p.habitos.filter(hab=>h[hab.id]).length;
            },0);
            return { wi, di, score, total: VP_PILARES.reduce((a,p)=>a+p.habitos.length,0) };
          })
        )
      )
    ).then(results => {
      const s = {};
      results.forEach(r => {
        if (!s[r.wi]) s[r.wi] = { score:0, total:0, dias:0 };
        if (r.total > 0) { s[r.wi].score += r.score; s[r.wi].total += r.total; s[r.wi].dias++; }
      });
      setScores(s);
    });
  }, [mesId]);

  return (
    <div>
      <div style={{fontSize:9,color:G.gold,letterSpacing:3,marginBottom:4}}>🃏 {mesLabel.toUpperCase()}</div>
      <div style={{fontSize:11,color:G.textSec,marginBottom:14,fontFamily:"system-ui,sans-serif"}}>Un Nuevo Comienzo · Tapas 2</div>

      <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
        {[0,1,2,3].map(wi => {
          const sc = scores[wi];
          const pct = sc && sc.total > 0 ? Math.round((sc.score/sc.total)*100) : 0;
          const color = pct===0?G.textDim:pct<50?"#C9724C":pct<80?G.gold:G.ok;
          return (
            <div key={wi} onClick={() => onWeekSelect(wi)}
              style={{border:`1px solid ${G.border}`,borderRadius:4,padding:"16px 12px",
                background:G.surf,cursor:"pointer",textAlign:"center"}}>
              <div style={{fontSize:20,marginBottom:6}}>🃏</div>
              <div style={{fontSize:12,fontWeight:600,color:G.text,marginBottom:6,letterSpacing:1,fontFamily:"system-ui,sans-serif"}}>SEMANA {wi+1}</div>
              {sc && sc.dias > 0 ? (
                <>
                  <div style={{height:3,background:"#ffffff08",borderRadius:2,overflow:"hidden",margin:"0 4px 6px"}}>
                    <div style={{height:3,width:`${pct}%`,background:color,borderRadius:2,boxShadow:`0 0 5px ${color}`}}/>
                  </div>
                  <div style={{fontSize:10,color,fontFamily:"system-ui,sans-serif"}}>{pct}% · {sc.dias}d</div>
                </>
              ) : (
                <div style={{fontSize:10,color:G.textDim,marginTop:4,fontFamily:"system-ui,sans-serif"}}>Sin registros</div>
              )}
            </div>
          );
        })}
      </div>

      {/* Resumen mensual por pilar */}
      <VpResumenMensual mesId={mesId} />
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// RESUMEN MENSUAL
// ═══════════════════════════════════════════════════════════════════════════════
function VpResumenMensual({ mesId }) {
  const [data, setData]     = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!firebaseOk) { setLoading(false); return; }
    Promise.all(
      [0,1,2,3].flatMap(wi =>
        DIAS.map((_, di) =>
          getDoc(doc(db, vpDayPath(mesId, wi, di))).then(snap => ({
            pilares: snap.exists() ? snap.data().pilares || {} : null
          }))
        )
      )
    ).then(results => {
      const pilarStats = {};
      VP_PILARES.forEach(p => { pilarStats[p.id] = { logrado:0, total:0, dias:0 }; });
      const pesos = [];
      const cinturas = [];
      const equity = []; // { dia: number, valor: number }
      const resultados = [];

      results.forEach(({ pilares }, idx) => {
        if (!pilares) return;
        VP_PILARES.forEach(p => {
          const h = pilares[p.id]?.habitos || {};
          const comp = p.habitos.filter(hab => h[hab.id]).length;
          pilarStats[p.id].logrado += comp;
          pilarStats[p.id].total   += p.habitos.length;
          pilarStats[p.id].dias++;
        });
        if (pilares.fitness?.peso) pesos.push(parseFloat(pilares.fitness.peso));
        if (pilares.fitness?.cintura) cinturas.push(parseFloat(pilares.fitness.cintura));
        if (pilares.trading?.equityCuenta) equity.push({ idx, valor: parseFloat(pilares.trading.equityCuenta) });
        if (pilares.trading?.resultadoUSD !== undefined && pilares.trading?.resultadoUSD !== "") {
          resultados.push(parseFloat(pilares.trading.resultadoUSD));
        }
      });

      setData({ pilarStats, pesos, cinturas, equity, resultados });
      setLoading(false);
    });
  }, [mesId]);

  if (loading || !data) return null;

  const pesoMin  = data.pesos.length ? Math.min(...data.pesos).toFixed(1) : null;
  const pesoMax  = data.pesos.length ? Math.max(...data.pesos).toFixed(1) : null;
  const pesoProm = data.pesos.length ? (data.pesos.reduce((a,b)=>a+b,0)/data.pesos.length).toFixed(1) : null;

  const cinturaMin  = data.cinturas.length ? Math.min(...data.cinturas).toFixed(1) : null;
  const cinturaMax  = data.cinturas.length ? Math.max(...data.cinturas).toFixed(1) : null;
  const cinturaProm = data.cinturas.length ? (data.cinturas.reduce((a,b)=>a+b,0)/data.cinturas.length).toFixed(1) : null;

  const equitySorted = [...data.equity].sort((a,b)=>a.idx-b.idx);
  const equityInicial = equitySorted.length ? equitySorted[0].valor : null;
  const equityActual  = equitySorted.length ? equitySorted[equitySorted.length-1].valor : null;
  const equityCambio  = (equityInicial!==null && equityActual!==null) ? (equityActual - equityInicial) : null;
  const resultadoTotal = data.resultados.length ? data.resultados.reduce((a,b)=>a+b,0) : null;

  return (
    <div style={{marginTop:16}}>
      <div style={{fontSize:9,color:G.gold,letterSpacing:2,marginBottom:10}}>
        📊 RESUMEN MENSUAL — 5 PILARES
      </div>

      {VP_PILARES.map(p => {
        const st = data.pilarStats[p.id];
        const pct = st.total > 0 ? Math.round((st.logrado/st.total)*100) : 0;
        const color = pct===0?G.textDim:pct<50?"#C9724C":pct<80?G.gold:G.ok;
        const c = p.color;
        return (
          <div key={p.id} style={{display:"flex",alignItems:"center",gap:10,
            padding:"10px 12px",border:`1px solid ${c.border}33`,borderRadius:4,
            background:c.bg,marginBottom:6}}>
            <span style={{fontSize:16}}>{c.emoji}</span>
            <div style={{flex:1}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:5}}>
                <span style={{fontSize:11,fontWeight:600,color:c.text,letterSpacing:.5,fontFamily:"system-ui,sans-serif"}}>{p.label}</span>
                <span style={{fontSize:13,fontWeight:700,color}}>{pct}%</span>
              </div>
              <div style={{height:3,background:"#ffffff08",borderRadius:2,overflow:"hidden"}}>
                <div style={{height:3,width:`${pct}%`,background:c.dot,borderRadius:2,boxShadow:`0 0 5px ${c.dot}`}}/>
              </div>
            </div>
          </div>
        );
      })}

      {/* Evolución de peso */}
      {pesoProm && (
        <div style={{border:"1px solid #C9724C44",borderRadius:4,padding:"12px",
          background:"#1a0500",marginTop:8}}>
          <div style={{fontSize:12,fontWeight:600,color:"#C9724C",marginBottom:8,letterSpacing:1,fontFamily:"system-ui,sans-serif"}}>
            ⚖️ PESO CORPORAL — RESUMEN MENSUAL
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8}}>
            {[["Mínimo",`${pesoMin}kg`],["Promedio",`${pesoProm}kg`],["Máximo",`${pesoMax}kg`]].map(([lbl,val])=>(
              <div key={lbl} style={{textAlign:"center",padding:"8px",background:G.surf2,
                border:"1px solid #C9724C44",borderRadius:3}}>
                <div style={{fontSize:9,color:G.textDim,marginBottom:4,fontFamily:"system-ui,sans-serif"}}>{lbl}</div>
                <div style={{fontSize:15,fontWeight:700,color:"#C9724C"}}>{val}</div>
              </div>
            ))}
          </div>
          <div style={{fontSize:10,color:"#C9724C",marginTop:8,opacity:.75,fontFamily:"system-ui,sans-serif"}}>
            {data.pesos.length} registros en el mes
          </div>
        </div>
      )}
      {/* Evolución de cintura */}
      {cinturaProm && (
        <div style={{border:"1px solid #6FA3D444",borderRadius:4,padding:"12px",
          background:"#04121a",marginTop:8}}>
          <div style={{fontSize:12,fontWeight:600,color:"#6FA3D4",marginBottom:8,letterSpacing:1,fontFamily:"system-ui,sans-serif"}}>
            📏 CINTURA — RESUMEN MENSUAL
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8}}>
            {[["Mínimo",`${cinturaMin}cm`],["Promedio",`${cinturaProm}cm`],["Máximo",`${cinturaMax}cm`]].map(([lbl,val])=>(
              <div key={lbl} style={{textAlign:"center",padding:"8px",background:G.surf2,
                border:"1px solid #6FA3D444",borderRadius:3}}>
                <div style={{fontSize:9,color:G.textDim,marginBottom:4,fontFamily:"system-ui,sans-serif"}}>{lbl}</div>
                <div style={{fontSize:15,fontWeight:700,color:"#6FA3D4"}}>{val}</div>
              </div>
            ))}
          </div>
          <div style={{fontSize:10,color:"#6FA3D4",marginTop:8,opacity:.75,fontFamily:"system-ui,sans-serif"}}>
            {data.cinturas.length} registros en el mes
          </div>
        </div>
      )}
      {/* Evolución de cuenta de trading */}
      {equityActual !== null && (
        <div style={{border:"1px solid #7AB85A44",borderRadius:4,padding:"12px",
          background:"#001a0f",marginTop:8}}>
          <div style={{fontSize:12,fontWeight:600,color:"#7AB85A",marginBottom:8,letterSpacing:1,fontFamily:"system-ui,sans-serif"}}>
            📈 CUENTA DE TRADING — EVOLUCIÓN MENSUAL
          </div>
          <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8,marginBottom:8}}>
            <div style={{textAlign:"center",padding:"8px",background:G.surf2,
              border:"1px solid #7AB85A44",borderRadius:3}}>
              <div style={{fontSize:9,color:G.textDim,marginBottom:4,fontFamily:"system-ui,sans-serif"}}>Equity actual</div>
              <div style={{fontSize:16,fontWeight:700,color:"#7AB85A"}}>${equityActual.toFixed(2)}</div>
            </div>
            <div style={{textAlign:"center",padding:"8px",background:G.surf2,
              border:"1px solid #7AB85A44",borderRadius:3}}>
              <div style={{fontSize:9,color:G.textDim,marginBottom:4,fontFamily:"system-ui,sans-serif"}}>Cambio en el mes</div>
              <div style={{fontSize:16,fontWeight:700,color:equityCambio>=0?"#7AB85A":"#C9724C"}}>
                {equityCambio>=0?"+":""}{equityCambio.toFixed(2)}
              </div>
            </div>
          </div>
          {resultadoTotal !== null && (
            <div style={{fontSize:11,color:G.textSec,marginBottom:8,fontFamily:"system-ui,sans-serif"}}>
              Resultado acumulado de operaciones registradas:{" "}
              <span style={{fontWeight:700,color:resultadoTotal>=0?"#7AB85A":"#C9724C"}}>
                {resultadoTotal>=0?"+":""}{resultadoTotal.toFixed(2)} USD
              </span>
            </div>
          )}
          {/* Mini gráfico de barras de equity por día registrado */}
          {equitySorted.length > 1 && (() => {
            const max = Math.max(...equitySorted.map(e=>e.valor));
            const min = Math.min(...equitySorted.map(e=>e.valor));
            const rango = max - min || 1;
            return (
              <div style={{display:"flex",gap:2,alignItems:"flex-end",height:40,marginTop:4}}>
                {equitySorted.map((e,i) => {
                  const h = Math.max(3, Math.round(((e.valor-min)/rango)*36));
                  return (
                    <div key={i} title={`$${e.valor.toFixed(2)}`}
                      style={{flex:1,height:h,background:"#7AB85A",borderRadius:1,opacity:.7}}/>
                  );
                })}
              </div>
            );
          })()}
          <div style={{fontSize:10,color:"#7AB85A",marginTop:8,opacity:.75,fontFamily:"system-ui,sans-serif"}}>
            {equitySorted.length} registros de equity en el mes
          </div>
        </div>
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// APP ROOT VIDA PERSONAL — mes → semana → día
// ═══════════════════════════════════════════════════════════════════════════════
// ═══════════════════════════════════════════════════════════════════════════════
// MÓDULO: WINTER ARC · PLAN 100 DÍAS — sistema de acción (hidratación · comidas ·
// balanza crudo→cocido · objetivos diarios/semanales/quincenales · logros · reinicio)
// Adaptado del reto viral "Winter Arc" (90-100 días, octubre→enero): 3 fases de
// ~33 días, hábitos no negociables y "versión mínima" para no romper la racha en
// un día difícil, en vez del check binario de siempre.
// Estado en UN documento: vida_personal/_plan100/estado/actual  (+ respaldo local)
// ═══════════════════════════════════════════════════════════════════════════════
const PLAN_PATH   = "vida_personal/_plan100/estado/actual";
const PLAN_LS_KEY = "vp_plan100_v1";
const PLAN_DIAS_TOTAL = 100;

// ── Fases Winter Arc (bloques de ~33 días) ────────────────────────────────────
const PLAN_FASES = [
  { id:1, nombre:"Cimientos",    rango:[1,33],  foco:"Solo 3 no negociables: las comidas del plan, el agua y cero extras. Nada de exigirte más todavía — la meta es no fallar." },
  { id:2, nombre:"Construcción", rango:[34,66], foco:"Mantené la Fase 1 y sumá un hábito de mentalidad: 10 minutos de lectura o diario, o nada de celular en tus primeros 30 minutos del día." },
  { id:3, nombre:"Empuje",       rango:[67,100],foco:"Subí la intensidad de un hábito que ya tenés instalado — más entrenos, más pasos o más precisión en las comidas. La recta final cuenta doble." },
];
function planFaseDeDia(diaN) {
  const d = diaN || 1;
  return PLAN_FASES.find(f => d >= f.rango[0] && d <= f.rango[1]) || PLAN_FASES[PLAN_FASES.length-1];
}
// Sugiere el Día 1: si todavía no llegó el 1° de octubre de este año, lo propone
// como inicio (arranque "oficial" del Winter Arc); si ya pasó, propone hoy.
function planSugerirInicio(hoy) {
  const [y, m] = hoy.split("-").map(Number);
  return m < 10 ? `${y}-10-01` : hoy;
}

const PLAN_DEFAULT = {
  version: 1,
  inicio: null,               // "YYYY-MM-DD" del Día 1
  intento: 1,
  historial: [],              // intentos anteriores archivados
  perfil: {
    peso0: "", cintura0: "", cuello: 39, altura: 180,
    bfObjetivo: 10, aguaMl: 3500,
    kcal: 2400, prot: 180, carbs: 260, grasas: 70,
  },
  // Reparto del día (ajustable). pct = % de las kcal/macros diarias.
  reparto: [
    { id:"desayuno", label:"Desayuno",       pct:25.4, hora:"07:30", nota:"4 huevos fritos (manteca light) + 2 Rapiditas con Finlandia light" },
    { id:"colacion", label:"Media mañana",   pct:10.4, hora:"10:30", nota:"2-3 galletas de arroz con mermelada de arándanos y Finlandia light" },
    { id:"tupper1",  label:"Almuerzo (fuente)", pct:32.1, hora:"13:00", nota:"Servido de las fuentes: proteína + papa/zanahoria + verdes" },
    { id:"tupper2",  label:"Cena (fuente)",     pct:32.1, hora:"20:30", nota:"Servido de las fuentes: proteína + papa/zanahoria + verdes" },
  ],
  arranque: {},               // pasos de "cómo empezar" tildados
  // dias: { "YYYY-MM-DD": { agua, comidas:{id: true|"min"|false}, entreno, descanso,
  //         sueno, sinExtras, mente (Fase 2+), peso, cintura, nota } }
  dias: {},
  revisiones: {},             // { quincenaIdx: true }
  notasSemana: {},            // { semanaIdx: "texto" } — qué ayudó/estorbó esa semana
  logros: {},                 // { logroId: timestamp }
  factores: {},               // factores cocido/crudo propios { "arroz": 2.6 }
};

// Factores cocido ÷ crudo (los de la teoría de la app) — editables con "mi factor"
const PLAN_FACTORES_BASE = [
  { id:"pollo",     label:"Pechuga de pollo",      f:0.73 },
  { id:"carne",     label:"Carne vacuna magra",    f:0.72 },
  { id:"arroz",     label:"Arroz blanco",          f:2.6  },
  { id:"pastas",    label:"Pastas",                f:2.3  },
  { id:"papa",      label:"Papa / batata hervida", f:0.9  },
  { id:"legumbres", label:"Legumbres secas",       f:2.7  },
];

// ── Fechas (siempre locales, formato ISO corto) ───────────────────────────────
function planISO(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
function planSumarDias(iso, n) {
  const [y,m,d] = iso.split("-").map(Number);
  return planISO(new Date(y, m-1, d+n));
}
function planDiasEntre(a, b) {
  const [y1,m1,d1] = a.split("-").map(Number), [y2,m2,d2] = b.split("-").map(Number);
  return Math.round((Date.UTC(y2,m2-1,d2) - Date.UTC(y1,m1-1,d1)) / 86400000);
}
function planNum(v) {
  const n = parseFloat(String(v ?? "").replace(",", "."));
  return isNaN(n) ? null : n;
}
function planFechaCorta(iso) {
  const [y,m,d] = iso.split("-").map(Number);
  const dt = new Date(y, m-1, d);
  return `${DIAS[(dt.getDay()+6)%7].slice(0,3)} ${d}/${m}`;
}
function planMerge(guardado) {
  const g = guardado || {};
  return {
    ...PLAN_DEFAULT, ...g,
    perfil: { ...PLAN_DEFAULT.perfil, ...(g.perfil||{}) },
    reparto: (g.reparto && g.reparto.length) ? g.reparto : PLAN_DEFAULT.reparto,
    arranque: g.arranque||{}, dias: g.dias||{}, revisiones: g.revisiones||{},
    notasSemana: g.notasSemana||{},
    logros: g.logros||{}, factores: g.factores||{}, historial: g.historial||[],
  };
}

// ── Macros por comida a partir del objetivo diario y el % de cada comida ──────
function planMacrosComida(perfil, pct) {
  const k = (pct||0) / 100;
  return {
    kcal: Math.round(perfil.kcal*k), prot: Math.round(perfil.prot*k),
    carbs: Math.round(perfil.carbs*k), grasas: Math.round(perfil.grasas*k),
  };
}

// ── Puntaje de un día ─────────────────────────────────────────────────────────
// NÚCLEO (define "día cumplido", nunca se rompe por usar la versión mínima):
// todas las comidas del plan (✓ completo o ➖ mínimo, ambos cuentan) + agua + sin extras.
// EXTRAS (suman al %, pero no rompen la racha): entreno/descanso, sueño y, desde
// la Fase 2 del Winter Arc, el hábito de mentalidad.
function planScoreDia(estado, iso) {
  const d = estado.dias[iso] || {};
  const comidasOk = estado.reparto.filter(r => d.comidas?.[r.id]).length; // true o "min" cuentan
  const comidasTot = estado.reparto.length;
  const comidasMinimos = estado.reparto.filter(r => d.comidas?.[r.id] === "min").length;
  const aguaOk = (d.agua||0) >= estado.perfil.aguaMl;
  const sinExtras = !!d.sinExtras;
  const entrenoOk = !!(d.entreno || d.descanso);
  const suenoOk = !!d.sueno;
  const diaN = estado.inicio ? planDiasEntre(estado.inicio, iso) + 1 : 1;
  const fase = planFaseDeDia(diaN);
  const menteAplica = fase.id >= 2;
  const menteOk = !!d.mente;
  const nucleoHecho = comidasOk + (aguaOk?1:0) + (sinExtras?1:0);
  const nucleoTotal = comidasTot + 2;
  const hechos = nucleoHecho + (entrenoOk?1:0) + (suenoOk?1:0) + (menteAplica && menteOk ? 1 : 0);
  const total = nucleoTotal + 2 + (menteAplica ? 1 : 0);
  return {
    comidasOk, comidasTot, comidasMinimos, aguaOk, sinExtras, entrenoOk, suenoOk,
    menteAplica, menteOk, fase, diaN,
    hechos, total, pct: Math.round(hechos/total*100),
    cumplido: nucleoHecho === nucleoTotal,
    hayRegistro: Object.keys(d).length > 0,
  };
}

// ── Rachas ────────────────────────────────────────────────────────────────────
function planRachas(estado, hoy) {
  if (!estado.inicio) return { actual:0, mejor:0, cumplidosTotal:0 };
  const n = planDiasEntre(estado.inicio, hoy);
  let mejor = 0, corrida = 0, cumplidosTotal = 0;
  for (let i = 0; i <= n; i++) {
    const ok = planScoreDia(estado, planSumarDias(estado.inicio, i)).cumplido;
    if (ok) { corrida++; cumplidosTotal++; mejor = Math.max(mejor, corrida); } else corrida = 0;
  }
  // racha actual: si hoy todavía no está cumplido, no la corta (cuenta hasta ayer)
  let actual = 0;
  let cursor = hoy;
  if (!planScoreDia(estado, cursor).cumplido) cursor = planSumarDias(cursor, -1);
  while (planDiasEntre(estado.inicio, cursor) >= 0 && planScoreDia(estado, cursor).cumplido) {
    actual++; cursor = planSumarDias(cursor, -1);
  }
  return { actual, mejor, cumplidosTotal };
}

// Racha ininterrumpida contando SIEMPRE desde el Día 1 (se corta en la primera
// falla, sin importar si después se retomó). Mide "fundación sólida": si cubre
// el rango de una fase, esa fase se completó sin saltearse ni un día.
function planRachaDesdeInicio(estado, hoy) {
  if (!estado.inicio) return 0;
  const n = planDiasEntre(estado.inicio, hoy);
  let r = 0;
  for (let i = 0; i <= n; i++) {
    if (planScoreDia(estado, planSumarDias(estado.inicio, i)).cumplido) r++; else break;
  }
  return r;
}

// ── Mediciones (peso / cintura) y % graso estimado (US Navy, misma fórmula de la app) ──
function planMediciones(estado) {
  return Object.keys(estado.dias).sort()
    .map(iso => ({ iso, peso: planNum(estado.dias[iso].peso), cintura: planNum(estado.dias[iso].cintura) }))
    .filter(m => m.peso != null || m.cintura != null);
}
function planCuerpoActual(estado) {
  const p = estado.perfil, med = planMediciones(estado);
  let peso = planNum(p.peso0), cintura = planNum(p.cintura0);
  med.forEach(m => { if (m.peso != null) peso = m.peso; if (m.cintura != null) cintura = m.cintura; });
  const bf0 = planNum(p.cintura0) ? vpCalcularBF(planNum(p.cintura0), planNum(p.altura)||180, planNum(p.cuello)||39) : null;
  const bf  = cintura ? vpCalcularBF(cintura, planNum(p.altura)||180, planNum(p.cuello)||39) : null;
  return { peso, cintura, bf, bf0, cintura0: planNum(p.cintura0), peso0: planNum(p.peso0) };
}

// ── Objetivo corporal: peso meta conservando masa magra y ritmo requerido ─────
function planObjetivoCorporal(estado, hoy) {
  const c = planCuerpoActual(estado);
  const bfObj = planNum(estado.perfil.bfObjetivo) || 10;
  if (!c.peso || c.bf == null) return null;
  const masaMagra = c.peso * (1 - c.bf/100);
  const pesoMeta = masaMagra / (1 - bfObj/100);
  const grasaAPerder = Math.max(0, c.peso - pesoMeta);
  const diasRestantes = estado.inicio ? Math.max(1, PLAN_DIAS_TOTAL - (planDiasEntre(estado.inicio, hoy) + 1)) : PLAN_DIAS_TOTAL;
  const kgSemana = grasaAPerder / (diasRestantes/7);
  const pctPesoSemana = kgSemana / c.peso * 100;
  let ritmo = "ok";
  if (grasaAPerder <= 0) ritmo = "meta";
  else if (pctPesoSemana > 1) ritmo = "irreal";
  else if (pctPesoSemana > 0.75) ritmo = "exigente";
  // % graso al inicio → avance hacia la meta (0..100)
  let avance = 0;
  if (c.bf0 != null && c.bf0 > bfObj) avance = Math.max(0, Math.min(100, (c.bf0 - c.bf) / (c.bf0 - bfObj) * 100));
  if (c.bf != null && c.bf <= bfObj) avance = 100;
  return { ...c, bfObj, masaMagra, pesoMeta, grasaAPerder, diasRestantes, kgSemana, pctPesoSemana, ritmo, avance };
}

// ── Objetivos SEMANALES (semana N del plan = días 7k+1 … 7k+7) ────────────────
function planMetasSemana(estado, hoy) {
  if (!estado.inicio) return { idx:0, metas:[] };
  const dn = planDiasEntre(estado.inicio, hoy);
  const idx = Math.max(0, Math.floor(dn/7));
  const dias = Array.from({length:7}, (_,i) => planSumarDias(estado.inicio, idx*7+i));
  const sc = dias.map(iso => planScoreDia(estado, iso));
  const cuenta = f => sc.filter(f).length;
  const meds = dias.filter(iso => { const d = estado.dias[iso]; return d && (planNum(d.peso) != null || planNum(d.cintura) != null); }).length;
  const metas = [
    { id:"s_cumplidos", emoji:"🎯", label:"Días cumplidos (comidas + agua + sin extras)", actual:cuenta(s=>s.cumplido), meta:5, unidad:"/7" },
    { id:"s_agua",      emoji:"💧", label:"Días con el agua completa",                    actual:cuenta(s=>s.aguaOk),   meta:5, unidad:"/7" },
    { id:"s_entreno",   emoji:"🏋️", label:"Entrenamientos realizados",                    actual:dias.filter(iso=>estado.dias[iso]?.entreno).length, meta:4, unidad:"" },
    { id:"s_sueno",     emoji:"😴", label:"Noches de buen descanso",                      actual:cuenta(s=>s.suenoOk),  meta:5, unidad:"/7" },
    { id:"s_medicion",  emoji:"📏", label:"Medición de peso / cintura",                   actual:meds,                  meta:1, unidad:"" },
  ].map(m => ({ ...m, ok: m.actual >= m.meta }));
  return { idx, dias, metas };
}

// ── Objetivos QUINCENALES (bloques de 15 días) ────────────────────────────────
function planMetasQuincena(estado, hoy) {
  if (!estado.inicio) return { idx:0, metas:[] };
  const dn = planDiasEntre(estado.inicio, hoy);
  const idx = Math.max(0, Math.floor(dn/15));
  const dias = Array.from({length:15}, (_,i) => planSumarDias(estado.inicio, idx*15+i));
  const cumplidos = dias.filter(iso => planScoreDia(estado, iso).cumplido).length;
  const meds = dias.map(iso => ({ iso, c: planNum(estado.dias[iso]?.cintura) })).filter(m => m.c != null);
  const nMed = dias.filter(iso => { const d = estado.dias[iso]; return d && (planNum(d.peso)!=null || planNum(d.cintura)!=null); }).length;
  // base de comparación: primera cintura de la quincena, o la cintura de referencia inicial
  const base = meds.length ? meds[0].c : planNum(estado.perfil.cintura0);
  const ultima = meds.length ? meds[meds.length-1].c : null;
  const delta = (base != null && ultima != null && meds.length >= 1) ? +(ultima - base).toFixed(1) : null;
  const previa = idx === 0 ? planNum(estado.perfil.cintura0) : null;
  const deltaVsPrev = (previa != null && ultima != null) ? +(ultima - previa).toFixed(1) : delta;
  const metas = [
    { id:"q_cumplidos", emoji:"🔥", label:"Días cumplidos en la quincena",       actual:cumplidos, meta:12, unidad:"/15", ok: cumplidos >= 12 },
    { id:"q_medicion",  emoji:"📏", label:"Mediciones (al menos 2)",              actual:nMed,      meta:2,  unidad:"",    ok: nMed >= 2 },
    { id:"q_cintura",   emoji:"📉", label:"Cintura baja ≥ 0,5 cm en la quincena", actual: deltaVsPrev == null ? 0 : Math.max(0, -deltaVsPrev), meta:0.5, unidad:" cm", ok: deltaVsPrev != null && deltaVsPrev <= -0.5, nota: deltaVsPrev == null ? "Cargá una cintura para medir" : `variación: ${deltaVsPrev>0?"+":""}${deltaVsPrev} cm` },
    { id:"q_revision",  emoji:"🧭", label:"Hice mi revisión quincenal y ajusté",  actual: estado.revisiones[idx]?1:0, meta:1, unidad:"", ok: !!estado.revisiones[idx], manual:true },
  ];
  return { idx, dias, metas };
}

// ── Catálogo de LOGROS — todo se calcula desde el registro real ───────────────
function planLogros(estado, hoy) {
  const r = planRachas(estado, hoy);
  const dias = Object.keys(estado.dias);
  const dd = iso => estado.dias[iso];
  const contar = f => dias.filter(iso => f(dd(iso), iso)).length;
  const aguaDias  = contar((d) => (d.agua||0) >= estado.perfil.aguaMl);
  const entrenos  = contar(d => d.entreno);
  const comidasCompletas = contar((d, iso) => planScoreDia(estado, iso).comidasOk === estado.reparto.length);
  const cuerpo = planCuerpoActual(estado);
  const med = planMediciones(estado);
  const bajoCintura = (cuerpo.cintura0 && cuerpo.cintura) ? +(cuerpo.cintura0 - cuerpo.cintura).toFixed(1) : 0;
  const bfActual = med.length ? cuerpo.bf : null;   // solo si hay una medición real dentro del plan

  // semana perfecta: 7 días seguidos cumplidos dentro de una semana del plan
  let semanaPerfecta = false;
  if (estado.inicio) {
    const n = planDiasEntre(estado.inicio, hoy);
    for (let w = 0; w*7+6 <= n; w++) {
      if (Array.from({length:7}, (_,i)=>planScoreDia(estado, planSumarDias(estado.inicio, w*7+i)).cumplido).every(Boolean)) semanaPerfecta = true;
    }
  }
  // "volviste": hay un día cumplido posterior a un tropiezo (día no cumplido tras haber cumplido antes)
  let volviste = false;
  if (estado.inicio) {
    const n = planDiasEntre(estado.inicio, hoy);
    let hubo = false, tropezo = false;
    for (let i = 0; i <= n; i++) {
      const ok = planScoreDia(estado, planSumarDias(estado.inicio, i)).cumplido;
      if (ok && tropezo) volviste = true;
      if (ok) hubo = true;
      else if (hubo && i < n) tropezo = true;   // el día de hoy sin cerrar no cuenta como tropiezo
    }
  }
  const rachaInicio = planRachaDesdeInicio(estado, hoy);
  const usoMinimo = dias.some(iso => Object.values(dd(iso).comidas || {}).includes("min"));
  const L = (id, cat, emoji, titulo, desc, actual, meta) => ({ id, cat, emoji, titulo, desc, actual: Math.min(actual, meta), meta, ok: actual >= meta });
  return [
    L("f1","Fases Winter Arc","🧱","Fase 1 — Cimientos","33 días seguidos sin fallar desde el Día 1",     rachaInicio, 33),
    L("f2","Fases Winter Arc","🏗️","Fase 2 — Construcción","66 días seguidos sin fallar desde el Día 1", rachaInicio, 66),
    L("f3","Fases Winter Arc","🚀","Fase 3 — Empuje","Los 100 días sin fallar ni uno desde el inicio",    rachaInicio, 100),
    { id:"min1", cat:"Resiliencia", emoji:"🪫", titulo:"Supervivencia inteligente",
      desc:"Usaste la versión mínima en un día difícil y la racha no se rompió",
      actual: usoMinimo?1:0, meta:1, ok: usoMinimo },
    L("c1","Constancia","👣","Primer paso","Cumplí tu primer día completo",              r.cumplidosTotal, 1),
    L("c3","Constancia","🔥","Ignición","3 días cumplidos seguidos",                     r.mejor, 3),
    L("c7","Constancia","🛡️","Semana de hierro","7 días cumplidos seguidos",              r.mejor, 7),
    L("c15","Constancia","⚔️","Quincena","15 días cumplidos seguidos",                    r.mejor, 15),
    L("c30","Constancia","🏔️","Un mes entero","30 días cumplidos seguidos",              r.mejor, 30),
    L("c50","Constancia","🌗","Mitad del camino","50 días cumplidos (en total)",         r.cumplidosTotal, 50),
    L("c100","Constancia","👑","Cambio físico","100 días cumplidos (en total)",          r.cumplidosTotal, 100),
    L("sp","Constancia","💎","Semana perfecta","Una semana del plan con 7/7 días cumplidos", semanaPerfecta?1:0, 1),
    L("h1","Hidratación","💧","Primera gota","Completá tu meta de agua un día",          aguaDias, 1),
    L("h7","Hidratación","🌊","Río","Meta de agua en 7 días",                             aguaDias, 7),
    L("h30","Hidratación","🌐","Océano","Meta de agua en 30 días",                       aguaDias, 30),
    L("k5","Cocina","🍱","Tupper en marcha","5 días con todas las comidas del plan",      comidasCompletas, 5),
    L("k21","Cocina","👨‍🍳","Maestro del tupper","21 días con todas las comidas",          comidasCompletas, 21),
    L("e10","Entrenamiento","💪","Diez sesiones","10 entrenamientos registrados",         entrenos, 10),
    L("e30","Entrenamiento","🏋️","Treinta sesiones","30 entrenamientos registrados",      entrenos, 30),
    L("m1","Cuerpo","📏","Punto de partida","Primera medición dentro del plan",           med.length, 1),
    L("m2","Cuerpo","📉","Cintura −2 cm","Bajá 2 cm de cintura",                          bajoCintura, 2),
    L("m5","Cuerpo","📐","Cintura −5 cm","Bajá 5 cm de cintura",                          bajoCintura, 5),
    L("m10","Cuerpo","🚀","Cintura −10 cm","Bajá 10 cm de cintura",                       bajoCintura, 10),
    { id:"b15", cat:"Cuerpo", emoji:"🎽", titulo:"Bajo 15%", desc:"% graso estimado ≤ 15%", meta:1, actual:(bfActual!=null&&bfActual<=15)?1:0, ok: bfActual!=null&&bfActual<=15 },
    { id:"b12", cat:"Cuerpo", emoji:"⚡", titulo:"Bajo 12%", desc:"% graso estimado ≤ 12%", meta:1, actual:(bfActual!=null&&bfActual<=12)?1:0, ok: bfActual!=null&&bfActual<=12 },
    { id:"b10", cat:"Cuerpo", emoji:"🏆", titulo:"META 10%",  desc:"% graso estimado ≤ tu objetivo", meta:1, actual:(bfActual!=null&&bfActual<=(planNum(estado.perfil.bfObjetivo)||10))?1:0, ok: bfActual!=null&&bfActual<=(planNum(estado.perfil.bfObjetivo)||10) },
    L("v1","Resiliencia","🌱","El que se levanta","Volviste a cumplir tras un día fallado", volviste?1:0, 1),
    L("v2","Resiliencia","♻️","Reinicio valiente","Reiniciaste el plan sin abandonar",      estado.historial.length, 1),
  ];
}

// ── Balanza crudo ↔ cocido ────────────────────────────────────────────────────
// Filas: {nombre, crudo (g total), cocido (g total ya cocido, opcional)} + N tuppers.
// Todo lo cocinado junto y bien mezclado se reparte en partes iguales.
function planDividirTuppers(filas, nTuppers) {
  const n = Math.max(1, parseInt(nTuppers) || 1);
  return filas.map(f => {
    const crudo = planNum(f.crudo), cocido = planNum(f.cocido);
    if (crudo == null || crudo <= 0) return { ...f, ok:false };
    return {
      nombre: f.nombre || "Ingrediente", ok:true,
      crudoPorTupper: crudo / n,
      cocidoPorTupper: cocido != null && cocido > 0 ? cocido / n : null,
      factor: cocido != null && cocido > 0 ? cocido / crudo : null,
    };
  });
}
function planFactorDe(estado, id) {
  if (estado.factores[id]) return estado.factores[id];
  return PLAN_FACTORES_BASE.find(x => x.id === id)?.f || null;
}

// ── Mensajes motivacionales — acción, no solo ánimo ──────────────────────────
const PLAN_MENSAJES = [
  "Hoy no tenés que ser perfecto: tenés que cumplir el núcleo. Comidas, agua, sin extras.",
  "La disciplina es hacer lo que dijiste, aunque ya no tengas ganas. Hoy la elegís vos.",
  "Cada tupper que abrís es un voto por el cuerpo que querés. Votá.",
  "El % graso baja en la cocina y se moldea en el gimnasio. Empezá por la cocina.",
  "No negocies con vos mismo a las 22:00. La decisión ya la tomaste a la mañana.",
  "Todo lo puedes en Cristo que te fortalece. Y la balanza también se usa con fe.",
  "Un día cumplido más. La constancia aburrida es la que cambia cuerpos.",
  "Si hoy tenés poca energía, cumplí lo mínimo: el próximo tupper, el agua y 10 minutos de movimiento.",
  "No compites con nadie: solo con el Álvaro de ayer. Superalo por 1%.",
  "El que comenzó en vos la buena obra, la perfeccionará. Vos poné la acción de hoy.",
  "Tomar agua no es un detalle: es rendimiento, saciedad y recuperación. Un vaso ahora.",
  "La motivación llega después de empezar. Abrí la app, tildá lo primero y seguí.",
  "Un tropiezo no es un fracaso; dos seguidos ya es un hábito nuevo. Hoy cortás la cadena.",
  "Pesá crudo, anotá crudo, dividí parejo. Sin dudas, sin vueltas. Sistema > ganas.",
  "Tu futuro yo con 10% de grasa te está mirando. ¿Qué quiere que hagas hoy?",
  "Encomienda tus obras al Señor y tus pensamientos serán afirmados. Avanzá con paz.",
  "El progreso real es lento y se nota en la cintura antes que en la balanza. Medite cada semana.",
  "Los días buenos suman. Los días difíciles construyen carácter. Los dos cuentan si cumplís.",
  "Preparar hoy los tupper de mañana es el mejor regalo que le hacés a tu yo de mañana.",
  "Eres más que vencedor. Levantate, cumplí el núcleo y cerrá el día con orgullo.",
];
function planMensaje(ctx) {
  const { diaN, racha, ayerFallo, hoyCumplido, aguaPct, hora } = ctx;
  if (hoyCumplido) return "🔥 Día cumplido. Cerraste el núcleo: comidas, agua y disciplina. Descansá tranquilo, mañana repetimos.";
  if (ayerFallo) return "Ayer quedó atrás. La regla es simple: nunca dos días seguidos. Hoy volvés con el próximo tupper y el primer vaso de agua.";
  if (racha >= 30) return `👑 ${racha} días seguidos. Esto ya no es motivación: es identidad. Seguí siendo esa persona.`;
  if (racha >= 14) return `⚔️ ${racha} días de racha. La mayoría abandona antes. Vos no. Cuidá la cadena hoy.`;
  if (racha >= 7)  return `🛡️ ${racha} días de racha. Una semana de hierro. Ahora a hacerla costumbre.`;
  if (racha >= 3)  return `🔥 ${racha} días seguidos. Se está prendiendo. No lo apagues hoy.`;
  if (hora >= 15 && aguaPct < 50) return "💧 Ya pasó la mitad del día y vas corto de agua. Tomá 500 ml ahora y ponete al día.";
  return PLAN_MENSAJES[((diaN || 0) + new Date().getDate()) % PLAN_MENSAJES.length];
}

// ── Persistencia: Firestore si hay, respaldo en localStorage ──────────────────
async function planCargarEstado() {
  if (firebaseOk) {
    try {
      const snap = await getDoc(doc(db, PLAN_PATH));
      if (snap.exists()) return planMerge(snap.data());
    } catch (e) {}
  }
  try {
    const raw = typeof localStorage !== "undefined" && localStorage.getItem(PLAN_LS_KEY);
    if (raw) return planMerge(JSON.parse(raw));
  } catch (e) {}
  return planMerge(null);
}
async function planGuardarEstado(estado) {
  const limpio = JSON.parse(JSON.stringify(estado));
  try { if (typeof localStorage !== "undefined") localStorage.setItem(PLAN_LS_KEY, JSON.stringify(limpio)); } catch (e) {}
  if (firebaseOk) { try { await setDoc(doc(db, PLAN_PATH), limpio); } catch (e) {} }
}
// Cada logro nuevo también queda como trofeo en la pantalla 🏆 TROFEOS
async function planEspejarTrofeo(logro) {
  if (!firebaseOk) return;
  try {
    const ref = doc(db, vpLogrosPath());
    const snap = await getDoc(ref);
    const items = snap.exists() ? (snap.data().items || []) : [];
    const id = `plan_${logro.id}`;
    if (items.some(i => i.id === id)) return;
    items.unshift({ id, fecha: Date.now(), ejercicioId:null, ejercicioLabel:`Plan 100 · ${logro.titulo}`, tipo:"manual", detalle: logro.desc, manual:false });
    await setDoc(ref, { items });
  } catch (e) {}
}

// ── Piezas visuales ───────────────────────────────────────────────────────────
function PlanBarra({ pct, color = G.gold, alto = 6 }) {
  return (
    <div style={{height:alto,background:"#ffffff0a",borderRadius:alto/2,overflow:"hidden"}}>
      <div style={{height:alto,width:`${Math.max(0,Math.min(100,pct))}%`,background:color,borderRadius:alto/2,transition:"width .3s",boxShadow:`0 0 6px ${color}55`}}/>
    </div>
  );
}
function PlanCaja({ titulo, children, color = G.gold, style }) {
  return (
    <div style={{border:`1px solid ${G.border}`,borderRadius:4,padding:"12px",background:G.surf2,marginBottom:10,...style}}>
      {titulo && <div style={{fontSize:9,color,letterSpacing:2,marginBottom:9,fontFamily:"'Courier New',monospace"}}>{titulo}</div>}
      {children}
    </div>
  );
}
function PlanCheck({ hecho, onClick, children, sub, derecha }) {
  return (
    <div onClick={onClick}
      style={{display:"flex",alignItems:"center",gap:10,padding:"10px 10px",marginBottom:5,borderRadius:4,cursor:"pointer",
        border:`1px solid ${hecho?"#5C8A4A66":G.border}`,background:hecho?G.okBg:G.surf,touchAction:"manipulation",WebkitTapHighlightColor:"transparent"}}>
      <div style={{width:20,height:20,borderRadius:4,flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center",
        border:`1px solid ${hecho?"#7AB85A":G.textDim}`,background:hecho?"#5C8A4A":"transparent",color:G.bg,fontSize:13,fontWeight:700}}>{hecho?"✓":""}</div>
      <div style={{flex:1,minWidth:0}}>
        <div style={{fontSize:12,color:hecho?"#7AB85A":G.text,fontFamily:"system-ui,sans-serif"}}>{children}</div>
        {sub && <div style={{fontSize:10,color:G.textSec,marginTop:2,fontFamily:"system-ui,sans-serif"}}>{sub}</div>}
      </div>
      {derecha}
    </div>
  );
}
function PlanInput({ label, value, onChange, unidad, tipo = "text", ancho }) {
  return (
    <label style={{display:"block",flex:ancho||1}}>
      <div style={{fontSize:10,color:G.textSec,marginBottom:3,fontFamily:"system-ui,sans-serif"}}>{label}</div>
      <div style={{display:"flex",alignItems:"center",gap:4}}>
        <input type={tipo} inputMode={tipo==="number"?"decimal":undefined} value={value ?? ""} onChange={e=>onChange(e.target.value)} style={S.inp(false)}/>
        {unidad && <span style={{fontSize:11,color:G.textDim}}>{unidad}</span>}
      </div>
    </label>
  );
}

// ═══════════════════════════════════════════════════════════════════════════════
// PANTALLA PRINCIPAL DEL PLAN
// ═══════════════════════════════════════════════════════════════════════════════
const PLAN_ARRANQUE = [
  { id:"a1", t:"Anotá tu punto de partida", d:"Peso, cintura (a la altura del ombligo) y una foto de frente y perfil. Sin esto no hay progreso medible." },
  { id:"a2", t:"Definí tu meta con números", d:"% graso objetivo, agua diaria y macros. Ya vienen cargados; ajustalos en la pestaña METAS." },
  { id:"a3", t:"Hacé la compra de la semana", d:"Abrí 🛒 Compras y 📦 Stock. Sin comida en casa no hay plan." },
  { id:"a4", t:"Cociná tu primer lote de tuppers", d:"Usá ⚖️ BALANZA: pesá crudo, cociná junto, pesá el total cocido y dividí parejo." },
  { id:"a5", t:"Dejá lista la botella de agua", d:"Marcá en la botella los tramos del día. El agua se gana con la botella a la vista." },
  { id:"a6", t:"Agendá tus entrenos de la semana", d:"Elegí los días y horarios en tu calendario. Un entreno sin hora no existe." },
  { id:"a7", t:"Elegí tu Día 1 y comprometete", d:"Puede ser hoy. Cuando lo elijas, tocá EMPEZAR. Desde ahí, solo se cumple el núcleo." },
];

function VpPlan({ onBack, onAbrirCocina, onAbrirPreparar, onAbrirCalculadora, onAbrirTabla, onAbrirCompras }) {
  const [estado, setEstado]   = useState(null);
  const [tab, setTab]         = useState("hoy");
  const [hoy, setHoy]         = useState(planISO());
  const [fechaSel, setFechaSel] = useState(planISO());
  const [aviso, setAviso]     = useState(null);
  const [confirma, setConfirma] = useState(null);
  const [inicioElegido, setInicioElegido] = useState(() => planSugerirInicio(planISO()));
  // Ejemplo precargado: pechuga cocinada aparte + verduras cocinadas juntas,
  // todo pesado en crudo (tal cual la primera receta real que carguemos acá).
  const [filas, setFilas]     = useState([
    { nombre:"Pollo",           crudo:"1000", cocido:"" },
    { nombre:"Zapallito verde", crudo:"1000", cocido:"" },
    { nombre:"Zanahoria",       crudo:"250",  cocido:"" },
    { nombre:"Cebolla",         crudo:"400",  cocido:"" },
    { nombre:"Papa",            crudo:"400",  cocido:"" },
    { nombre:"Morrón",          crudo:"400",  cocido:"" },
  ]);
  const [nTuppers, setNTuppers] = useState("2");
  const [conv, setConv]       = useState({ alimento:"pollo", modo:"crudo", peso:"" });
  const [tablaLista, setTablaLista] = useState(!!vpTablaNutricionalCache);
  const listo = useRef(false);

  // Carga inicial + refresco de "hoy" si la app queda abierta pasada la medianoche
  useEffect(() => {
    planCargarEstado().then(e => { setEstado(e); listo.current = true; });
    const t = setInterval(() => setHoy(planISO()), 60000);
    if (!vpTablaNutricionalCache) vpCargarTablaNutricional().then(() => setTablaLista(true));
    else setTablaLista(true);
    return () => clearInterval(t);
  }, []);

  // Autoguardado liviano
  useEffect(() => {
    if (!estado || !listo.current) return;
    const t = setTimeout(() => planGuardarEstado(estado), 500);
    return () => clearTimeout(t);
  }, [estado]);

  // Desbloqueo de logros (con aviso y espejo en Trofeos)
  useEffect(() => {
    if (!estado || !listo.current) return;
    const nuevos = planLogros(estado, hoy).filter(l => l.ok && !estado.logros[l.id]);
    if (nuevos.length === 0) return;
    const ts = Date.now();
    setEstado(e => ({ ...e, logros: { ...e.logros, ...Object.fromEntries(nuevos.map(l => [l.id, ts])) } }));
    setAviso(nuevos[0]);
    nuevos.forEach(planEspejarTrofeo);
    const t = setTimeout(() => setAviso(null), 6000);
    return () => clearTimeout(t);
  }, [estado && JSON.stringify(estado.dias), estado && estado.inicio, hoy]);

  if (!estado) {
    return <div style={{minHeight:"100vh",background:G.bg,color:G.textDim,display:"flex",alignItems:"center",justifyContent:"center",
      fontFamily:"'Courier New',monospace",letterSpacing:2,fontSize:11}}>CARGANDO PLAN...</div>;
  }

  const upd = fn => setEstado(prev => { const c = JSON.parse(JSON.stringify(prev)); fn(c); return c; });
  const perfil = estado.perfil;
  const comenzo = !!estado.inicio && planDiasEntre(estado.inicio, hoy) >= 0;
  // Elegiste Día 1 pero todavía no llegó (ej. "arranco el 1° de octubre" dicho hoy 28/9)
  const pendienteInicio = !!estado.inicio && !comenzo;
  const diasParaArrancar = pendienteInicio ? -planDiasEntre(estado.inicio, hoy) : 0;
  const diaN = comenzo ? planDiasEntre(estado.inicio, hoy) + 1 : 0;
  const rachas = planRachas(estado, hoy);
  const obj = planObjetivoCorporal(estado, hoy);
  const logros = planLogros(estado, hoy);
  const logrados = logros.filter(l => l.ok).length;
  const faseActual = planFaseDeDia(diaN || 1);

  // Día que se está editando (hoy por defecto; se puede retroceder para completar un olvido)
  const fecha = comenzo ? fechaSel : hoy;
  const dia = estado.dias[fecha] || {};
  const sc = planScoreDia(estado, fecha);
  const setDia = (campo, valor) => upd(c => { c.dias[fecha] = c.dias[fecha] || {}; c.dias[fecha][campo] = valor; });
  const toggleDia = campo => setDia(campo, !dia[campo]);
  // Ciclo de 3 estados por comida: vacío → ✓ completo → ➖ mínimo (día difícil,
  // igual cuenta para el núcleo) → vacío de nuevo.
  const cicloComida = v => v === true ? "min" : v === "min" ? false : true;
  const toggleComida = id => upd(c => { c.dias[fecha] = c.dias[fecha] || {}; c.dias[fecha].comidas = c.dias[fecha].comidas || {}; c.dias[fecha].comidas[id] = cicloComida(c.dias[fecha].comidas[id]); });
  const sumarAgua = ml => upd(c => { c.dias[fecha] = c.dias[fecha] || {}; c.dias[fecha].agua = Math.max(0, (c.dias[fecha].agua||0) + ml); });
  const setPerfil = (k, v) => upd(c => { c.perfil[k] = v; });

  const ayer = planSumarDias(hoy, -1);
  const ayerFallo = comenzo && planDiasEntre(estado.inicio, ayer) >= 0 && !planScoreDia(estado, ayer).cumplido;
  const aguaPctHoy = Math.round(((estado.dias[hoy]?.agua||0) / (planNum(perfil.aguaMl)||3500)) * 100);
  const mensaje = planMensaje({ diaN, racha: rachas.actual, ayerFallo, hoyCumplido: planScoreDia(estado, hoy).cumplido, aguaPct: aguaPctHoy, hora: new Date().getHours() });

  function empezar() {
    upd(c => { c.inicio = inicioElegido; c.arranque.a7 = true; });
    setFechaSel(planISO());
    setTab(planDiasEntre(inicioElegido, hoy) >= 0 ? "hoy" : "reinicio");
  }
  function empezarHoy() {
    upd(c => { c.inicio = hoy; });
    setFechaSel(hoy); setTab("hoy");
  }
  function reinicioTotal(motivo) {
    upd(c => {
      c.historial.push({ intento: c.intento, inicio: c.inicio, fin: planISO(), dias: comenzo ? diaN : 0, cumplidos: rachas.cumplidosTotal, mejorRacha: rachas.mejor, motivo });
      c.intento += 1; c.inicio = planISO(); c.dias = {}; c.revisiones = {}; c.logros = {};
    });
    setConfirma(null); setFechaSel(planISO()); setTab("hoy");
  }

  const TABS = [["hoy","⚡ HOY"],["comidas","🍽 COMIDAS"],["balanza","⚖️ BALANZA"],["metas","🎯 METAS"],["logros","🏆 LOGROS"],["reinicio","🔄 REINICIO"]];
  const fmt = n => Math.round(n).toLocaleString("es-AR");
  const fmt1 = n => (Math.round(n*10)/10).toLocaleString("es-AR");
  const btnGrande = { width:"100%", padding:"12px", borderRadius:4, border:"none", background:G.gold, color:G.bg, fontSize:12, fontWeight:700, cursor:"pointer", letterSpacing:1, touchAction:"manipulation" };
  const btnLinea  = { flex:1, padding:"10px 4px", borderRadius:3, border:`1px solid ${G.border}`, background:G.surf, color:G.textSec, fontSize:10, fontWeight:600, cursor:"pointer", touchAction:"manipulation" };

  // ───────────────────────── HOY ─────────────────────────
  const tabHoy = pendienteInicio ? (
    <PlanCaja titulo="❄️ TU DÍA 1 YA ESTÁ ELEGIDO">
      <div style={{fontSize:12,color:G.textSec,lineHeight:1.6,marginBottom:12,fontFamily:"system-ui,sans-serif"}}>
        Tu Winter Arc arranca el <strong style={{color:G.gold}}>{planFechaCorta(estado.inicio)}</strong> — faltan <strong style={{color:G.gold}}>{diasParaArrancar} día{diasParaArrancar===1?"":"s"}</strong>.
        Usá ese tiempo para terminar los 7 pasos de arranque en 🔄 REINICIO.
      </div>
      <div style={{display:"flex",gap:6}}>
        <button style={{...btnLinea,flex:1}} onClick={()=>setTab("reinicio")}>VER PASOS DE ARRANQUE</button>
        <button style={{...btnLinea,flex:1,borderColor:G.goldMid,color:G.gold}} onClick={empezarHoy}>EMPEZAR HOY MEJOR</button>
      </div>
    </PlanCaja>
  ) : !comenzo ? (
    <PlanCaja titulo="TODAVÍA NO EMPEZASTE">
      <div style={{fontSize:12,color:G.textSec,lineHeight:1.6,marginBottom:12,fontFamily:"system-ui,sans-serif"}}>
        Tu plan de 100 días arranca cuando elijas el Día 1. Andá a <strong style={{color:G.gold}}>🔄 REINICIO</strong> y seguí los 7 pasos de arranque.
      </div>
      <button style={btnGrande} onClick={()=>setTab("reinicio")}>🚀 IR A CÓMO EMPEZAR</button>
    </PlanCaja>
  ) : (
    <>
      {/* navegación de día */}
      <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",marginBottom:8}}>
        <button style={S.btnSm(false)} disabled={planDiasEntre(estado.inicio, fecha) <= 0} onClick={()=>setFechaSel(planSumarDias(fecha,-1))}>◀</button>
        <div style={{fontSize:11,color:G.text,letterSpacing:1,fontFamily:"'Courier New',monospace"}}>
          {fecha===hoy ? "HOY" : planFechaCorta(fecha).toUpperCase()} · DÍA {planDiasEntre(estado.inicio, fecha)+1}
        </div>
        <button style={S.btnSm(false)} disabled={fecha>=hoy} onClick={()=>setFechaSel(planSumarDias(fecha,1))}>▶</button>
      </div>

      <div style={{fontSize:10,lineHeight:1.5,marginBottom:10,fontFamily:"system-ui,sans-serif",
        color: sc.fase.id===1?"#6FA3D4":sc.fase.id===2?"#D4A35C":"#C9724C"}}>
        <strong>FASE {sc.fase.id} · {sc.fase.nombre.toUpperCase()}</strong> (días {sc.fase.rango[0]}–{sc.fase.rango[1]}) — {sc.fase.foco}
      </div>

      <PlanCaja titulo="NÚCLEO DEL DÍA" style={{borderColor: sc.cumplido ? "#5C8A4A" : G.border}}>
        <div style={{display:"flex",justifyContent:"space-between",fontSize:11,color:G.textSec,marginBottom:5,fontFamily:"system-ui,sans-serif"}}>
          <span>{sc.cumplido ? "🔥 Día cumplido" : "Falta para cerrar el día"}</span>
          <span style={{color:G.text}}>{sc.pct}%</span>
        </div>
        <PlanBarra pct={sc.pct} color={sc.cumplido ? "#7AB85A" : G.gold}/>
      </PlanCaja>

      {/* Hidratación */}
      <PlanCaja titulo="💧 HIDRATACIÓN" color="#6FA3D4">
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:6}}>
          <div style={{fontSize:22,fontWeight:700,color:"#6FA3D4",fontFamily:"'Courier New',monospace"}}>{fmt1((dia.agua||0)/1000)} L</div>
          <div style={{fontSize:11,color:G.textSec,fontFamily:"system-ui,sans-serif"}}>meta {fmt1((planNum(perfil.aguaMl)||3500)/1000)} L</div>
        </div>
        <PlanBarra pct={((dia.agua||0)/(planNum(perfil.aguaMl)||3500))*100} color="#6FA3D4" alto={8}/>
        <div style={{display:"flex",gap:6,marginTop:10}}>
          {[[-250,"−250"],[250,"+250 ml"],[500,"+500 ml"],[750,"+750 ml"]].map(([ml,l])=>(
            <button key={ml} onClick={()=>sumarAgua(ml)} style={{...btnLinea,color:ml<0?G.textDim:"#6FA3D4",borderColor:ml<0?G.border:"#6FA3D444"}}>{l}</button>
          ))}
        </div>
        <div style={{fontSize:10,color:G.textDim,lineHeight:1.6,marginTop:8,fontFamily:"system-ui,sans-serif"}}>
          Ritmo sugerido: 500 ml al despertar · 500 ml a media mañana · 500 ml antes de cada comida · 750 ml durante el entrenamiento · el resto a la tarde.
          Orina clara = vas bien.
        </div>
      </PlanCaja>

      {/* Comidas — 3 estados: vacío / ✓ completo / ➖ mínimo (día difícil, igual cuenta) */}
      <PlanCaja titulo="🍽 COMIDAS DEL PLAN">
        {estado.reparto.map(r => {
          const m = planMacrosComida(perfil, r.pct);
          const v = dia.comidas?.[r.id];
          const st = v === true ? "completo" : v === "min" ? "minimo" : "vacio";
          const color = st==="completo" ? "#7AB85A" : st==="minimo" ? "#D4A35C" : G.textDim;
          const bg = st==="completo" ? G.okBg : st==="minimo" ? "#2a1f0a" : G.surf;
          const icon = st==="completo" ? "✓" : st==="minimo" ? "➖" : "";
          return (
            <div key={r.id} onClick={()=>toggleComida(r.id)}
              style={{display:"flex",alignItems:"center",gap:10,padding:"10px 10px",marginBottom:5,borderRadius:4,cursor:"pointer",
                border:`1px solid ${st==="vacio"?G.border:color+"66"}`,background:bg,touchAction:"manipulation",WebkitTapHighlightColor:"transparent"}}>
              <div style={{width:20,height:20,borderRadius:4,flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center",
                border:`1px solid ${st==="vacio"?G.textDim:color}`,background:st==="vacio"?"transparent":color,color:G.bg,fontSize:13,fontWeight:700}}>{icon}</div>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontSize:12,color:st==="vacio"?G.text:color,fontFamily:"system-ui,sans-serif"}}>
                  {r.label}{st==="minimo" && <span style={{fontSize:9,marginLeft:6,color:G.textDim}}>(versión mínima)</span>}
                </div>
                <div style={{fontSize:10,color:G.textSec,marginTop:2,fontFamily:"system-ui,sans-serif"}}>{r.hora} · {m.kcal} kcal · P{m.prot} C{m.carbs} G{m.grasas}</div>
              </div>
            </div>
          );
        })}
        <div style={{fontSize:9,color:G.textDim,marginBottom:8,fontFamily:"system-ui,sans-serif"}}>
          Tocá para completo ✓ · tocá de nuevo para versión mínima ➖ (igual cuenta, no rompe la racha) · una tercera vez la vacía.
        </div>
        <PlanCheck hecho={!!dia.sinExtras} onClick={()=>toggleDia("sinExtras")} sub="Nada fuera del plan (picoteo, gaseosas, alcohol, 'un bocadito')">Cumplí sin extras</PlanCheck>
      </PlanCaja>

      {sc.menteAplica && (
        <PlanCaja titulo="🧠 HÁBITO DE MENTALIDAD (Fase 2+)">
          <PlanCheck hecho={!!dia.mente} onClick={()=>toggleDia("mente")}
            sub="10 min de lectura o diario, o nada de celular en tus primeros 30 min del día">
            Cumplí mi hábito de mentalidad
          </PlanCheck>
        </PlanCaja>
      )}

      {/* Cuerpo y hábitos */}
      <PlanCaja titulo="💪 ENTRENO Y DESCANSO">
        <PlanCheck hecho={!!dia.entreno} onClick={()=>upd(c=>{c.dias[fecha]=c.dias[fecha]||{};c.dias[fecha].entreno=!c.dias[fecha].entreno; if(c.dias[fecha].entreno)c.dias[fecha].descanso=false;})} sub="CrossFit / fuerza / cardio">Entrené hoy</PlanCheck>
        <PlanCheck hecho={!!dia.descanso} onClick={()=>upd(c=>{c.dias[fecha]=c.dias[fecha]||{};c.dias[fecha].descanso=!c.dias[fecha].descanso; if(c.dias[fecha].descanso)c.dias[fecha].entreno=false;})} sub="Tu 'versión mínima' de movimiento en un día difícil: caminata suave, movilidad">Descanso activo</PlanCheck>
        <PlanCheck hecho={!!dia.sueno} onClick={()=>toggleDia("sueno")} sub="Dormí 7 h o más">Buen descanso anoche</PlanCheck>
      </PlanCaja>

      <PlanCaja titulo="📏 MEDICIÓN (1 vez por semana, en ayunas)">
        <div style={{display:"flex",gap:8}}>
          <PlanInput label="Peso" tipo="number" unidad="kg" value={dia.peso} onChange={v=>setDia("peso",v)}/>
          <PlanInput label="Cintura (ombligo)" tipo="number" unidad="cm" value={dia.cintura} onChange={v=>setDia("cintura",v)}/>
        </div>
        {planNum(dia.cintura) && (
          <div style={{fontSize:11,color:G.gold,marginTop:8,fontFamily:"system-ui,sans-serif"}}>
            % graso estimado (US Navy): <strong>{fmt1(vpCalcularBF(planNum(dia.cintura), planNum(perfil.altura)||180, planNum(perfil.cuello)||39))}%</strong> · orientativo (±3-4%), sirve para ver la tendencia.
          </div>
        )}
      </PlanCaja>

      <PlanCaja titulo="📝 NOTA DEL DÍA">
        <textarea value={dia.nota||""} onChange={e=>setDia("nota",e.target.value)} placeholder="¿Qué salió bien? ¿Qué ajusto mañana?"
          style={{...S.inp(false),height:64,resize:"none"}}/>
      </PlanCaja>
    </>
  );

  // ───────────────────────── COMIDAS ─────────────────────────
  const sumaPct = estado.reparto.reduce((a, r) => a + (planNum(r.pct)||0), 0);
  const tabComidas = (
    <>
      <PlanCaja titulo="CÓMO SE DIVIDE TU DÍA">
        <div style={{fontSize:11,color:G.textSec,lineHeight:1.6,marginBottom:10,fontFamily:"system-ui,sans-serif"}}>
          Tu objetivo diario se reparte en comidas. Cada tupper lleva la misma porción cocinada. Podés ajustar el % de cada una (tiene que sumar 100).
        </div>
        {estado.reparto.map((r, i) => {
          const m = planMacrosComida(perfil, planNum(r.pct)||0);
          return (
            <div key={r.id} style={{border:`1px solid ${G.border}`,borderRadius:4,padding:"10px",background:G.surf,marginBottom:6}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:4}}>
                <div style={{fontSize:13,color:G.text,fontWeight:600,fontFamily:"system-ui,sans-serif"}}>{r.label}</div>
                <div style={{fontSize:11,color:G.gold}}>{r.hora}</div>
              </div>
              <div style={{fontSize:10,color:G.textSec,marginBottom:6,fontFamily:"system-ui,sans-serif"}}>{r.nota}</div>
              <div style={{display:"flex",gap:10,fontSize:11,color:G.text,marginBottom:8,fontFamily:"system-ui,sans-serif"}}>
                <span><strong style={{color:G.gold}}>{m.kcal}</strong> kcal</span><span>P <strong>{m.prot}</strong></span><span>C <strong>{m.carbs}</strong></span><span>G <strong>{m.grasas}</strong></span>
              </div>
              <div style={{display:"flex",gap:8}}>
                <PlanInput label="% del día" tipo="number" value={r.pct} onChange={v=>upd(c=>{c.reparto[i].pct=v;})}/>
                <PlanInput label="Hora" value={r.hora} onChange={v=>upd(c=>{c.reparto[i].hora=v;})}/>
              </div>
            </div>
          );
        })}
        <div style={{fontSize:11,color:Math.round(sumaPct)===100?"#7AB85A":"#C9724C",fontFamily:"system-ui,sans-serif"}}>
          Suma: {sumaPct}% {Math.round(sumaPct)===100 ? "✓" : "— debe sumar 100"}
        </div>
      </PlanCaja>

      <PlanCaja titulo="REGLAS DE ORO DEL PLATO">
        {[
          ["🥩","Proteína primero","Palma de la mano de proteína magra en cada comida principal."],
          ["🍚","Carbo según el día","Más carbo los días de entreno, y siempre alrededor del entrenamiento."],
          ["🥦","Verdura libre","La mitad del volumen del plato: saciedad casi sin calorías."],
          ["🫒","Grasa medida","Aceite y frutos secos se pesan. Son las calorías que más se escapan."],
        ].map(([e,t,d])=>(
          <div key={t} style={{display:"flex",gap:10,marginBottom:8}}>
            <div style={{fontSize:18}}>{e}</div>
            <div style={{fontFamily:"system-ui,sans-serif"}}><div style={{fontSize:12,color:G.text,fontWeight:600}}>{t}</div><div style={{fontSize:11,color:G.textSec,lineHeight:1.5}}>{d}</div></div>
          </div>
        ))}
      </PlanCaja>
      {onAbrirPreparar && (
        <button onClick={()=>onAbrirPreparar()} style={{...btnLinea,width:"100%",marginBottom:6,padding:"12px 4px",background:G.gold,color:G.bg,border:"none",fontSize:11}}>
          🍱 COCINA Y PORCIONES (compra → cocción → cuánto servirte)
        </button>
      )}
      <div style={{display:"flex",gap:6,marginBottom:6}}>
        <button style={btnLinea} onClick={()=>onAbrirCocina?.()}>🍳 COCINA</button>
        <button style={btnLinea} onClick={()=>onAbrirCompras?.()}>🛒 COMPRAS</button>
        <button style={btnLinea} onClick={()=>onAbrirTabla?.()}>📊 TABLA</button>
      </div>
    </>
  );

  // ───────────────────────── BALANZA (crudo ↔ cocido) ─────────────────────────
  const resultados = planDividirTuppers(filas, nTuppers);
  const factoresLista = [
    ...PLAN_FACTORES_BASE.map(f => ({ id:f.id, label:f.label, f: estado.factores[f.id] || f.f, propio: !!estado.factores[f.id] })),
    ...Object.keys(estado.factores).filter(k => !PLAN_FACTORES_BASE.some(b => b.id === k)).map(k => ({ id:k, label:k, f:estado.factores[k], propio:true })),
  ];
  const convF = (factoresLista.find(x => x.id === conv.alimento) || {}).f;
  const convPeso = planNum(conv.peso);
  const convRes = (convF && convPeso) ? (conv.modo === "crudo" ? convPeso * convF : convPeso / convF) : null;

  // Macros reales del lote (según tu tabla nutricional 📊) y cuánto aporta cada tupper.
  // No todos los ingredientes tienen por qué estar en la tabla — los que no se
  // reconocen simplemente no suman (se avisa cuál falta cargar).
  const nTuppersNum = Math.max(1, parseInt(nTuppers) || 1);
  const noEncontrados = [];
  const macrosBatch = !tablaLista ? null : filas.reduce((acc, f) => {
    const crudo = planNum(f.crudo);
    if (!f.nombre?.trim() || !crudo) return acc;
    const calc = vpCalcularNutricionIngrediente(f.nombre, crudo / 1000, "kg");
    if (!calc) { noEncontrados.push(f.nombre); return acc; }
    return { kcal:acc.kcal+calc.kcal, carbs:acc.carbs+calc.carbs, prot:acc.prot+calc.prot, grasas:acc.grasas+calc.grasas };
  }, { kcal:0, carbs:0, prot:0, grasas:0 });
  const macrosPorTupper = macrosBatch && {
    kcal:   macrosBatch.kcal   / nTuppersNum,
    carbs:  macrosBatch.carbs  / nTuppersNum,
    prot:   macrosBatch.prot   / nTuppersNum,
    grasas: macrosBatch.grasas / nTuppersNum,
  };
  // Objetivo por tupper = promedio de las comidas que NO son desayuno (tupper 1 / tupper 2, etc.)
  const comidasNoDesayuno = vpPrepComidasFuente(estado.reparto);
  const objetivoTupper = comidasNoDesayuno.length ? comidasNoDesayuno.reduce((acc, r) => {
    const m = planMacrosComida(perfil, planNum(r.pct) || 0);
    return { kcal:acc.kcal+m.kcal, carbs:acc.carbs+m.carbs, prot:acc.prot+m.prot, grasas:acc.grasas+m.grasas };
  }, { kcal:0, carbs:0, prot:0, grasas:0 }) : null;
  if (objetivoTupper) { const n = comidasNoDesayuno.length; objetivoTupper.kcal/=n; objetivoTupper.carbs/=n; objetivoTupper.prot/=n; objetivoTupper.grasas/=n; }
  const deltaTupper = (macrosPorTupper && objetivoTupper) ? {
    kcal:   objetivoTupper.kcal   - macrosPorTupper.kcal,
    carbs:  objetivoTupper.carbs  - macrosPorTupper.carbs,
    prot:   objetivoTupper.prot   - macrosPorTupper.prot,
    grasas: objetivoTupper.grasas - macrosPorTupper.grasas,
  } : null;
  const SUGERENCIAS_AGREGADO = {
    carbs:  "papa/batata hervida, arroz o avena (100 g de papa ≈ 17 g de carbo)",
    grasas: "aceite de oliva, palta o frutos secos (1 cucharada de aceite ≈ 14 g de grasa)",
    prot:   "más pollo/carne, huevo o un scoop de proteína (100 g de pollo ≈ 23 g de proteína)",
  };
  const tabBalanza = (
    <>
      {onAbrirPreparar && (
        <button onClick={()=>onAbrirPreparar()} style={{...btnLinea,width:"100%",marginBottom:10,padding:"12px 4px",background:G.gold,color:G.bg,border:"none",fontSize:11}}>
          🍱 NUEVO: COCINA Y PORCIONES (pesás cada fuente y te dice cuánto servirte)
        </button>
      )}
      <PlanCaja titulo="LA REGLA QUE ELIMINA LA CONFUSIÓN">
        <div style={{fontSize:12,color:G.text,lineHeight:1.7,fontFamily:"system-ui,sans-serif"}}>
          <div>1️⃣ <strong>Anotá SIEMPRE el peso crudo</strong> (es el que usa la tabla nutricional).</div>
          <div>2️⃣ Cociná todo junto y pesá el <strong>total cocido</strong> (tarando la olla o el bowl).</div>
          <div>3️⃣ Dividí el cocido en <strong>partes iguales</strong> entre los tuppers.</div>
          <div>4️⃣ Cada tupper tiene <strong>1/N del crudo</strong>, sin importar cuánto pese cocido.</div>
        </div>
        <div style={{fontSize:10,color:G.textSec,marginTop:8,lineHeight:1.5,fontFamily:"system-ui,sans-serif"}}>
          Los nutrientes no cambian al cocinar: cambia el agua. Por eso el crudo manda y el cocido solo sirve para repartir.
        </div>
      </PlanCaja>

      <PlanCaja titulo="1) DIVIDIR MI LOTE EN TUPPERS">
        <div style={{display:"flex",gap:8,marginBottom:8,alignItems:"flex-end"}}>
          <PlanInput label="Cantidad de tuppers" tipo="number" value={nTuppers} onChange={setNTuppers} ancho={1}/>
        </div>
        {filas.map((f, i) => {
          const r = resultados[i];
          return (
            <div key={i} style={{border:`1px solid ${G.border}`,borderRadius:4,padding:"8px",background:G.surf,marginBottom:6}}>
              <div style={{display:"flex",gap:6,marginBottom:6}}>
                <PlanInput label="Ingrediente" value={f.nombre} onChange={v=>setFilas(filas.map((x,j)=>j===i?{...x,nombre:v}:x))} ancho={1.6}/>
                <PlanInput label="Crudo total" tipo="number" unidad="g" value={f.crudo} onChange={v=>setFilas(filas.map((x,j)=>j===i?{...x,crudo:v}:x))}/>
                <PlanInput label="Cocido total" tipo="number" unidad="g" value={f.cocido} onChange={v=>setFilas(filas.map((x,j)=>j===i?{...x,cocido:v}:x))}/>
              </div>
              {r?.ok && (
                <div style={{fontSize:11,color:G.text,fontFamily:"system-ui,sans-serif",lineHeight:1.6}}>
                  <div>Por tupper: <strong style={{color:G.gold}}>{fmt(r.crudoPorTupper)} g crudo</strong>{r.cocidoPorTupper && <> → poné <strong style={{color:"#7AB85A"}}>{fmt(r.cocidoPorTupper)} g cocido</strong></>}</div>
                  {r.factor && (
                    <div style={{fontSize:10,color:G.textSec}}>
                      Factor: ×{r.factor.toFixed(2)}{" "}
                      <span onClick={()=>upd(c=>{c.factores[(f.nombre||"").trim().toLowerCase()||"alimento"]=+r.factor.toFixed(2);})}
                        style={{color:G.gold,cursor:"pointer",textDecoration:"underline"}}>guardar como mi factor</span>
                    </div>
                  )}
                </div>
              )}
              {filas.length > 1 && <div onClick={()=>setFilas(filas.filter((_,j)=>j!==i))} style={{fontSize:10,color:G.textDim,cursor:"pointer",marginTop:4}}>quitar</div>}
            </div>
          );
        })}
        <button style={{...btnLinea,width:"100%"}} onClick={()=>setFilas([...filas,{nombre:"",crudo:"",cocido:""}])}>+ Ingrediente</button>
        <div style={{fontSize:10,color:G.textDim,marginTop:8,lineHeight:1.5,fontFamily:"system-ui,sans-serif"}}>
          Si cocinás cada cosa por separado (pollo aparte, arroz aparte), cargá el cocido de cada uno: te dice cuánto va de cada cosa en el tupper. Si lo cocinás mezclado, dejá "cocido" vacío y repartí la mezcla en partes iguales.
        </div>
      </PlanCaja>

      {noEncontrados.length > 0 && (
        <div style={{fontSize:10,color:"#C9724C",marginBottom:10,fontFamily:"system-ui,sans-serif"}}>
          ⚠ No encontré en tu 📊 Tabla nutricional: {noEncontrados.join(", ")}. Esos no están sumados abajo — cargalos en la Tabla para que entren en la cuenta.
        </div>
      )}

      {macrosPorTupper && objetivoTupper && (
        <PlanCaja titulo="2) ¿CUBRE TU OBJETIVO DE CADA TUPPER?">
          <div style={{fontSize:11,color:G.textSec,marginBottom:8,fontFamily:"system-ui,sans-serif"}}>
            Con {nTuppersNum} tupper{nTuppersNum>1?"s":""}, esto es lo que aporta cada uno según tu 📊 Tabla nutricional, comparado con el objetivo de un almuerzo/cena (promedio de tus comidas que no son desayuno).
          </div>
          {[["kcal","Calorías","",""],["prot","Proteína","g","prot"],["carbs","Carbohidratos","g","carbs"],["grasas","Grasas","g","grasas"]].map(([k,l,u,sk])=>{
            const aporta = macrosPorTupper[k], obj = objetivoTupper[k], delta = deltaTupper[k];
            const cubierto = delta <= 0.5;
            return (
              <div key={k} style={{marginBottom:9}}>
                <div style={{display:"flex",justifyContent:"space-between",fontSize:11,fontFamily:"system-ui,sans-serif",marginBottom:3}}>
                  <span style={{color:G.text}}>{l}</span>
                  <span style={{color:G.textSec}}>{fmt(aporta)}{u} / {fmt(obj)}{u} objetivo</span>
                </div>
                <PlanBarra pct={(aporta/obj)*100} color={cubierto?"#7AB85A":"#C9724C"} alto={5}/>
                <div style={{fontSize:10,marginTop:3,color:cubierto?"#7AB85A":"#C9724C",fontFamily:"system-ui,sans-serif"}}>
                  {cubierto
                    ? (delta < -0.5 ? `✓ cubierto, con ${fmt(-delta)}${u} de margen` : "✓ cubierto")
                    : sk ? `Te faltan ${fmt(delta)}${u} — agregá ${SUGERENCIAS_AGREGADO[sk]}.`
                         : `Te faltan ${fmt(delta)}${u} — se completa solo al agregar lo de arriba.`}
                </div>
              </div>
            );
          })}
          {deltaTupper.prot < -20 && (
            <div style={{fontSize:10,color:G.textDim,marginTop:4,lineHeight:1.5,fontFamily:"system-ui,sans-serif"}}>
              La proteína queda bastante por encima del objetivo (esto pasa cuando 1 kg de pollo se reparte en pocos tuppers). No es un problema —ayuda a la saciedad y a cuidar el músculo en déficit— pero si querés ajustar más fino, usá menos pollo por tupper o repartí este lote en más tuppers.
            </div>
          )}
        </PlanCaja>
      )}

      <PlanCaja titulo="3) CONVERTIDOR RÁPIDO">
        <div style={{display:"flex",gap:6,marginBottom:8}}>
          {[["crudo","Tengo CRUDO → ¿cocido?"],["cocido","Tengo COCIDO → ¿crudo?"]].map(([id,l])=>(
            <button key={id} onClick={()=>setConv({...conv,modo:id})} style={{...btnLinea,...(conv.modo===id?{background:G.goldDim,color:G.gold,borderColor:G.goldMid}:{})}}>{l}</button>
          ))}
        </div>
        <select value={conv.alimento} onChange={e=>setConv({...conv,alimento:e.target.value})} style={{...S.inp(false),marginBottom:8}}>
          {factoresLista.map(f => <option key={f.id} value={f.id}>{f.label} (×{f.f}){f.propio?" · mi factor":""}</option>)}
        </select>
        <PlanInput label={conv.modo==="crudo"?"Peso crudo":"Peso cocido"} tipo="number" unidad="g" value={conv.peso} onChange={v=>setConv({...conv,peso:v})}/>
        {convRes != null && (
          <div style={{marginTop:10,padding:"10px",borderRadius:4,background:G.goldDim,border:`1px solid ${G.goldMid}`,fontSize:13,color:G.text,fontFamily:"system-ui,sans-serif"}}>
            {conv.modo==="crudo" ? <>{fmt(convPeso)} g crudo ≈ <strong style={{color:G.gold}}>{fmt(convRes)} g cocido</strong></>
                                 : <>{fmt(convPeso)} g cocido ≈ <strong style={{color:G.gold}}>{fmt(convRes)} g crudo</strong></>}
          </div>
        )}
        <div style={{fontSize:10,color:G.textDim,marginTop:8,lineHeight:1.5,fontFamily:"system-ui,sans-serif"}}>
          Los factores son promedios. Para máxima precisión, usá el bloque 1 una vez por alimento y guardá tu factor real: queda guardado para siempre.
        </div>
      </PlanCaja>
      <button style={{...btnLinea,width:"100%",borderColor:G.goldMid,color:G.gold,background:G.goldDim}} onClick={()=>onAbrirCalculadora?.()}>🎯 ABRIR CALCULADORA DE OBJETIVO (macros por tupper)</button>
    </>
  );

  // ───────────────────────── METAS ─────────────────────────
  const semana = planMetasSemana(estado, hoy);
  const quincena = planMetasQuincena(estado, hoy);
  const filaMeta = m => (
    <div key={m.id} style={{marginBottom:9}}>
      <div style={{display:"flex",justifyContent:"space-between",fontSize:11,marginBottom:3,fontFamily:"system-ui,sans-serif"}}>
        <span style={{color:m.ok?"#7AB85A":G.text}}>{m.ok?"✓ ":""}{m.emoji} {m.label}</span>
        <span style={{color:G.textSec,whiteSpace:"nowrap"}}>{Math.round(m.actual*10)/10}{m.unidad?"":""} / {m.meta}{m.unidad}</span>
      </div>
      <PlanBarra pct={(m.actual/m.meta)*100} color={m.ok?"#7AB85A":G.gold} alto={5}/>
      {m.nota && <div style={{fontSize:10,color:G.textDim,marginTop:2}}>{m.nota}</div>}
    </div>
  );
  const metasDiarias = [
    { id:"d1", emoji:"🍽", label:"Todas las comidas del plan", ok: sc.comidasOk===sc.comidasTot, actual:sc.comidasOk, meta:sc.comidasTot, unidad:"" },
    { id:"d2", emoji:"💧", label:"Meta de agua", ok: sc.aguaOk, actual:Math.round(((estado.dias[fecha]?.agua||0)/1000)*10)/10, meta:(planNum(perfil.aguaMl)||3500)/1000, unidad:" L" },
    { id:"d3", emoji:"🚫", label:"Sin extras fuera del plan", ok: sc.sinExtras, actual: sc.sinExtras?1:0, meta:1, unidad:"" },
    { id:"d4", emoji:"💪", label:"Entrenar o descanso activo", ok: sc.entrenoOk, actual: sc.entrenoOk?1:0, meta:1, unidad:"" },
    { id:"d5", emoji:"😴", label:"Dormir bien", ok: sc.suenoOk, actual: sc.suenoOk?1:0, meta:1, unidad:"" },
  ];
  const tabMetas = !comenzo ? (
    <PlanCaja titulo="AÚN SIN PLAN ACTIVO">
      <div style={{fontSize:12,color:G.textSec,marginBottom:10,fontFamily:"system-ui,sans-serif"}}>Elegí tu Día 1 en REINICIO y acá vas a ver tus objetivos diarios, semanales y quincenales.</div>
      <button style={btnGrande} onClick={()=>setTab("reinicio")}>IR A CÓMO EMPEZAR</button>
    </PlanCaja>
  ) : (
    <>
      <PlanCaja titulo={`FASE ${faseActual.id} · ${faseActual.nombre.toUpperCase()}`}>
        <div style={{fontSize:11,color:G.textSec,lineHeight:1.6,marginBottom:8,fontFamily:"system-ui,sans-serif"}}>{faseActual.foco}</div>
        <PlanBarra pct={((diaN-faseActual.rango[0]+1)/(faseActual.rango[1]-faseActual.rango[0]+1))*100}
          color={faseActual.id===1?"#6FA3D4":faseActual.id===2?"#D4A35C":"#C9724C"}/>
        <div style={{fontSize:10,color:G.textDim,marginTop:4,fontFamily:"system-ui,sans-serif"}}>Día {diaN} de 100 · Fase {faseActual.id} de 3</div>
      </PlanCaja>
      <PlanCaja titulo={`HOY · ${fecha===hoy?"DÍA "+diaN:planFechaCorta(fecha).toUpperCase()}`}>{metasDiarias.map(filaMeta)}</PlanCaja>
      <PlanCaja titulo={`SEMANA ${semana.idx+1} (días ${semana.idx*7+1}–${semana.idx*7+7})`}>
        {semana.metas.map(filaMeta)}
        <div style={{marginTop:8}}>
          <div style={{fontSize:10,color:G.textSec,marginBottom:3,fontFamily:"system-ui,sans-serif"}}>¿Qué ayudó o qué estorbó esta semana?</div>
          <textarea value={estado.notasSemana?.[semana.idx] || ""} placeholder="Ej: la semana laboral complicó el almuerzo; cociné de más el finde y ayudó mucho."
            onChange={e=>upd(c=>{ c.notasSemana = c.notasSemana || {}; c.notasSemana[semana.idx] = e.target.value; })}
            style={{...S.inp(false),height:52,resize:"none"}}/>
        </div>
      </PlanCaja>
      <PlanCaja titulo={`QUINCENA ${quincena.idx+1} (días ${quincena.idx*15+1}–${quincena.idx*15+15})`}>
        {quincena.metas.map(filaMeta)}
        <PlanCheck hecho={!!estado.revisiones[quincena.idx]} onClick={()=>upd(c=>{c.revisiones[quincena.idx]=!c.revisiones[quincena.idx];})}
          sub="Miré mediciones y rachas, y decidí un ajuste (comida, cardio, sueño).">Revisión quincenal hecha</PlanCheck>
      </PlanCaja>

      <PlanCaja titulo="🎯 CAMINO AL % GRASO OBJETIVO">
        {!obj ? (
          <div style={{fontSize:11,color:G.textSec,fontFamily:"system-ui,sans-serif"}}>Cargá peso y cintura iniciales (abajo) para calcular tu peso meta y el ritmo requerido.</div>
        ) : (
          <>
            <div style={{display:"flex",justifyContent:"space-between",fontFamily:"system-ui,sans-serif",marginBottom:6}}>
              <div><div style={{fontSize:10,color:G.textSec}}>Hoy (est.)</div><div style={{fontSize:20,fontWeight:700,color:G.text}}>{fmt1(obj.bf)}%</div></div>
              <div style={{textAlign:"center"}}><div style={{fontSize:10,color:G.textSec}}>Peso meta</div><div style={{fontSize:20,fontWeight:700,color:G.gold}}>{fmt1(obj.pesoMeta)} kg</div></div>
              <div style={{textAlign:"right"}}><div style={{fontSize:10,color:G.textSec}}>Objetivo</div><div style={{fontSize:20,fontWeight:700,color:"#7AB85A"}}>{obj.bfObj}%</div></div>
            </div>
            <PlanBarra pct={obj.avance} color="#7AB85A" alto={8}/>
            <div style={{fontSize:11,color:G.textSec,lineHeight:1.6,marginTop:8,fontFamily:"system-ui,sans-serif"}}>
              {obj.ritmo==="meta" ? "🏆 Ya estás en tu meta de % graso. Ahora toca mantener." :
                <>Te faltan ≈ <strong style={{color:G.text}}>{fmt1(obj.grasaAPerder)} kg de grasa</strong> (conservando {fmt1(obj.masaMagra)} kg de masa magra). Con {obj.diasRestantes} días restantes son <strong style={{color:G.text}}>{obj.kgSemana.toFixed(2)} kg/semana</strong> ({obj.pctPesoSemana.toFixed(2)}% del peso).</>}
            </div>
            {obj.ritmo==="exigente" && <div style={{fontSize:11,color:"#D4C46F",marginTop:6,fontFamily:"system-ui,sans-serif"}}>⚠ Ritmo exigente (0,75–1% semanal): posible, pero sin margen de error. Cuidá proteína y sueño.</div>}
            {obj.ritmo==="irreal" && <div style={{fontSize:11,color:"#C9724C",marginTop:6,fontFamily:"system-ui,sans-serif"}}>⚠ Más de 1% de tu peso por semana no es sostenible sin perder músculo. Con este punto de partida conviene estirar la meta (p. ej. 12% en 100 días y 10% en el siguiente ciclo). Es mejor llegar sano que llegar rápido.</div>}
          </>
        )}
      </PlanCaja>

      <PlanCaja titulo="⚙️ MIS DATOS Y OBJETIVOS">
        <div style={{display:"flex",gap:8,marginBottom:8}}>
          <PlanInput label="Peso inicial" tipo="number" unidad="kg" value={perfil.peso0} onChange={v=>setPerfil("peso0",v)}/>
          <PlanInput label="Cintura inicial" tipo="number" unidad="cm" value={perfil.cintura0} onChange={v=>setPerfil("cintura0",v)}/>
        </div>
        <div style={{display:"flex",gap:8,marginBottom:8}}>
          <PlanInput label="Altura" tipo="number" unidad="cm" value={perfil.altura} onChange={v=>setPerfil("altura",v)}/>
          <PlanInput label="Cuello" tipo="number" unidad="cm" value={perfil.cuello} onChange={v=>setPerfil("cuello",v)}/>
          <PlanInput label="% graso meta" tipo="number" unidad="%" value={perfil.bfObjetivo} onChange={v=>setPerfil("bfObjetivo",v)}/>
        </div>
        <div style={{display:"flex",gap:8,marginBottom:8}}>
          <PlanInput label="Agua diaria" tipo="number" unidad="ml" value={perfil.aguaMl} onChange={v=>setPerfil("aguaMl",v)}/>
          <PlanInput label="Calorías" tipo="number" unidad="kcal" value={perfil.kcal} onChange={v=>setPerfil("kcal",v)}/>
        </div>
        <div style={{display:"flex",gap:8}}>
          <PlanInput label="Proteína" tipo="number" unidad="g" value={perfil.prot} onChange={v=>setPerfil("prot",v)}/>
          <PlanInput label="Carbos" tipo="number" unidad="g" value={perfil.carbs} onChange={v=>setPerfil("carbs",v)}/>
          <PlanInput label="Grasas" tipo="number" unidad="g" value={perfil.grasas} onChange={v=>setPerfil("grasas",v)}/>
        </div>
      </PlanCaja>
    </>
  );

  // ───────────────────────── LOGROS ─────────────────────────
  const cats = [...new Set(logros.map(l => l.cat))];
  const tabLogros = (
    <>
      <PlanCaja>
        <div style={{display:"flex",alignItems:"center",gap:12}}>
          <div style={{fontSize:30}}>🏆</div>
          <div style={{flex:1}}>
            <div style={{fontSize:16,fontWeight:700,color:G.gold,fontFamily:"'Courier New',monospace"}}>{logrados} / {logros.length}</div>
            <div style={{fontSize:10,color:G.textSec,fontFamily:"system-ui,sans-serif",marginBottom:5}}>logros desbloqueados · también aparecen en 🏆 TROFEOS</div>
            <PlanBarra pct={(logrados/logros.length)*100}/>
          </div>
        </div>
      </PlanCaja>
      {cats.map(cat => (
        <PlanCaja key={cat} titulo={cat.toUpperCase()}>
          {logros.filter(l => l.cat === cat).map(l => (
            <div key={l.id} style={{display:"flex",gap:10,alignItems:"center",marginBottom:9,opacity:l.ok?1:.75}}>
              <div style={{width:36,height:36,borderRadius:4,flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center",fontSize:18,
                background:l.ok?G.goldDim:"#ffffff05",border:`1px solid ${l.ok?G.goldMid:G.border}`,filter:l.ok?"none":"grayscale(1)"}}>{l.emoji}</div>
              <div style={{flex:1,minWidth:0,fontFamily:"system-ui,sans-serif"}}>
                <div style={{fontSize:12,fontWeight:600,color:l.ok?G.gold:G.text}}>{l.titulo}{l.ok && estado.logros[l.id] ? <span style={{fontSize:9,color:G.textDim,fontWeight:400}}> · {planFechaCorta(planISO(new Date(estado.logros[l.id])))}</span> : null}</div>
                <div style={{fontSize:10,color:G.textSec,marginBottom:3}}>{l.desc}</div>
                {!l.ok && l.meta > 1 && <PlanBarra pct={(l.actual/l.meta)*100} alto={4}/>}
              </div>
              {!l.ok && l.meta > 1 && <div style={{fontSize:10,color:G.textDim}}>{Math.round(l.actual*10)/10}/{l.meta}</div>}
            </div>
          ))}
        </PlanCaja>
      ))}
    </>
  );

  // ───────────────────────── REINICIO ─────────────────────────
  const tabReinicio = (
    <>
      {pendienteInicio ? (
        <PlanCaja titulo="❄️ DÍA 1 CONFIRMADO">
          <div style={{fontSize:12,color:G.text,lineHeight:1.6,marginBottom:10,fontFamily:"system-ui,sans-serif"}}>
            Arranca el <strong style={{color:G.gold}}>{planFechaCorta(estado.inicio)}</strong> — faltan {diasParaArrancar} día{diasParaArrancar===1?"":"s"}.
            Mientras tanto, terminá los pasos de abajo.
          </div>
          {PLAN_ARRANQUE.map(p => (
            <PlanCheck key={p.id} hecho={!!estado.arranque[p.id]} onClick={()=>upd(c=>{c.arranque[p.id]=!c.arranque[p.id];})} sub={p.d}>{p.t}</PlanCheck>
          ))}
          <div style={{display:"flex",gap:6,marginTop:10}}>
            <PlanInput label="Cambiar mi Día 1" tipo="date" value={inicioElegido} onChange={setInicioElegido}/>
          </div>
          <div style={{display:"flex",gap:6,marginTop:8}}>
            <button style={{...btnLinea,flex:1}} onClick={empezar}>GUARDAR NUEVA FECHA</button>
            <button style={{...btnGrande,flex:1}} onClick={empezarHoy}>🔥 EMPEZAR HOY</button>
          </div>
        </PlanCaja>
      ) : !comenzo ? (
        <>
          <PlanCaja titulo="❄️ WINTER ARC — DE DÓNDE SALE ESTO">
            <div style={{fontSize:11,color:G.textSec,lineHeight:1.6,fontFamily:"system-ui,sans-serif"}}>
              Está inspirado en el <strong style={{color:G.gold}}>"Winter Arc"</strong>, el reto viral de 90-100 días (octubre → enero)
              que busca máxima disciplina antes de fin de año. Lo adaptamos a tu objetivo de bajar a {planNum(perfil.bfObjetivo)||10}% de grasa:
              100 días en <strong style={{color:G.gold}}>3 fases</strong> de ~33 días (Cimientos → Construcción → Empuje), y la regla de oro:
              en un día difícil usá la <strong style={{color:"#D4A35C"}}>versión mínima</strong> (➖) en una comida en vez de fallar del todo —
              eso también cuenta y no te rompe la racha.
            </div>
          </PlanCaja>

          <PlanCaja titulo="🚀 CÓMO EMPEZAR — 7 PASOS">
            <div style={{fontSize:11,color:G.textSec,lineHeight:1.6,marginBottom:10,fontFamily:"system-ui,sans-serif"}}>
              Empezar bien es preparar el terreno antes del Día 1. Tildá cada paso a medida que lo hacés. El Winter Arc "oficial" arranca
              el 1° de octubre — por eso te lo dejamos precargado como fecha, pero tu Día 1 es el que vos elijas.
            </div>
            {PLAN_ARRANQUE.map(p => (
              <PlanCheck key={p.id} hecho={!!estado.arranque[p.id]} onClick={()=>upd(c=>{c.arranque[p.id]=!c.arranque[p.id];})} sub={p.d}>{p.t}</PlanCheck>
            ))}
            <div style={{marginTop:10}}>
              <PlanInput label="Mi Día 1 es" tipo="date" value={inicioElegido} onChange={setInicioElegido}/>
            </div>
            <button style={{...btnGrande,marginTop:10}} onClick={empezar}>🔥 EMPEZAR MIS 100 DÍAS</button>
          </PlanCaja>
        </>
      ) : (
        <PlanCaja titulo={`ESTÁS EN EL DÍA ${diaN}`}>
          <div style={{fontSize:12,color:G.text,lineHeight:1.6,fontFamily:"system-ui,sans-serif"}}>
            Intento n.º {estado.intento} · empezó el {planFechaCorta(estado.inicio)} · racha {rachas.actual} · mejor racha {rachas.mejor}.
          </div>
        </PlanCaja>
      )}

      <PlanCaja titulo="🆘 ME SALÍ DEL PLAN — QUÉ HACER">
        {[
          ["1","No compenses ni ayunes","Saltearte comidas para 'arreglarlo' dispara el picoteo. La comida siguiente es la del plan."],
          ["2","Volvé en la próxima comida","No 'desde el lunes'. La regla: nunca dos días seguidos fuera del plan."],
          ["3","Núcleo mínimo del día difícil","Agua completa + el próximo tupper + 10 minutos de movimiento. Eso ya es un día ganado."],
          ["4","Anotá qué pasó","En la nota del día: ¿hambre, cansancio, evento? Ajustá para que no se repita."],
        ].map(([n,t,d])=>(
          <div key={n} style={{display:"flex",gap:10,marginBottom:9}}>
            <div style={{width:22,height:22,borderRadius:"50%",background:G.goldDim,border:`1px solid ${G.goldMid}`,color:G.gold,display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,fontWeight:700,flexShrink:0}}>{n}</div>
            <div style={{fontFamily:"system-ui,sans-serif"}}><div style={{fontSize:12,color:G.text,fontWeight:600}}>{t}</div><div style={{fontSize:11,color:G.textSec,lineHeight:1.5}}>{d}</div></div>
          </div>
        ))}
      </PlanCaja>

      {comenzo && (
        <PlanCaja titulo="🔄 REINICIAR DESDE CERO" color="#C9724C">
          <div style={{fontSize:11,color:G.textSec,lineHeight:1.6,marginBottom:10,fontFamily:"system-ui,sans-serif"}}>
            Si necesitás empezar un ciclo nuevo (vacaciones, enfermedad, semanas perdidas), podés reiniciar. Tu intento actual se archiva con sus números
            y desbloqueás <strong style={{color:G.gold}}>♻️ Reinicio valiente</strong>. Tus mediciones iniciales y objetivos se mantienen.
          </div>
          {confirma === "reinicio" ? (
            <div style={{display:"flex",gap:6}}>
              <button style={{...btnGrande,background:"#C9724C"}} onClick={()=>reinicioTotal("Reinicio manual")}>SÍ, REINICIAR HOY</button>
              <button style={{...btnLinea}} onClick={()=>setConfirma(null)}>CANCELAR</button>
            </div>
          ) : (
            <button style={{...btnLinea,width:"100%",borderColor:"#C9724C66",color:"#C9724C"}} onClick={()=>setConfirma("reinicio")}>REINICIAR EL PLAN (nuevo Día 1 = hoy)</button>
          )}
        </PlanCaja>
      )}

      {estado.historial.length > 0 && (
        <PlanCaja titulo="INTENTOS ANTERIORES">
          {estado.historial.map((h, i) => (
            <div key={i} style={{fontSize:11,color:G.textSec,padding:"6px 0",borderBottom:i<estado.historial.length-1?`1px solid ${G.border}`:"none",fontFamily:"system-ui,sans-serif"}}>
              <strong style={{color:G.text}}>Intento {h.intento}</strong> · {h.dias} días · {h.cumplidos} cumplidos · mejor racha {h.mejorRacha}
              <div style={{fontSize:10,color:G.textDim}}>{h.inicio} → {h.fin}</div>
            </div>
          ))}
        </PlanCaja>
      )}
    </>
  );

  return (
    <div style={{fontFamily:"system-ui,sans-serif",maxWidth:430,margin:"0 auto",color:G.text,paddingBottom:56,minHeight:"100vh",background:G.bg}}>
      {/* Header */}
      <div style={{padding:"1rem 1rem .75rem",borderBottom:`1px solid ${G.border}`,background:G.surf,marginBottom:10,position:"sticky",top:0,zIndex:5}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:8}}>
          <div>
            <div style={{fontSize:13,fontWeight:700,color:G.gold,letterSpacing:1,fontFamily:"'Courier New',monospace"}}>🔥 WINTER ARC</div>
            <div style={{fontSize:10,color:G.textSec,marginTop:2}}>{comenzo ? `Día ${Math.min(diaN,100)}/100 · Fase ${faseActual.id} · racha ${rachas.actual} 🔥` : "Reto de 100 días · aún sin empezar"}</div>
          </div>
          <button onClick={onBack} style={S.btnSm(false)}>☰ Pilares</button>
        </div>
        <PlanBarra pct={comenzo ? Math.min(100, diaN) : 0} alto={5}/>
      </div>

      <div style={{padding:"0 1rem"}}>
        {/* Mensaje motivacional */}
        <div style={{border:`1px solid ${G.goldMid}`,background:G.goldDim,borderRadius:4,padding:"12px",marginBottom:10,fontSize:12,color:G.text,lineHeight:1.6}}>
          {mensaje}
        </div>

        {aviso && (
          <div onClick={()=>{setAviso(null); setTab("logros");}} style={{border:"1px solid #7AB85A",background:G.okBg,borderRadius:4,padding:"10px 12px",marginBottom:10,cursor:"pointer"}}>
            <div style={{fontSize:9,color:"#7AB85A",letterSpacing:2,fontFamily:"'Courier New',monospace"}}>🏆 LOGRO DESBLOQUEADO</div>
            <div style={{fontSize:13,color:G.text,fontWeight:600,marginTop:3}}>{aviso.emoji} {aviso.titulo}</div>
            <div style={{fontSize:11,color:G.textSec}}>{aviso.desc}</div>
          </div>
        )}

        {/* Tabs */}
        <div style={{display:"flex",gap:4,marginBottom:12,overflowX:"auto",paddingBottom:2}}>
          {TABS.map(([id,l]) => (
            <button key={id} onClick={()=>setTab(id)}
              style={{whiteSpace:"nowrap",padding:"7px 10px",fontSize:10,cursor:"pointer",letterSpacing:.5,
                border:`1px solid ${tab===id?G.gold:G.border}`,borderRadius:3,background:tab===id?G.goldDim:G.surf2,
                color:tab===id?G.gold:G.textSec,fontWeight:tab===id?700:500,touchAction:"manipulation"}}>{l}</button>
          ))}
        </div>

        {tab==="hoy" && tabHoy}
        {tab==="comidas" && tabComidas}
        {tab==="balanza" && tabBalanza}
        {tab==="metas" && tabMetas}
        {tab==="logros" && tabLogros}
        {tab==="reinicio" && tabReinicio}
      </div>
    </div>
  );
}


// ═══════════════════════════════════════════════════════════════════════════
// GASTOS FIJOS (HOGAR) — Gas, luz, agua, internet…
//  · PLANTILLA: se carga UNA sola vez (nombre, N° de cliente, notas) y se reutiliza todos los meses.
//  · REGISTRO MENSUAL: cada mes solo se carga el MONTO y se tilda "pagado".
//  · Lo PAGADO suma al gasto del mes en Compras (total mensual, ranking por categoría e historial).
//  · ALERTA: desde el día 5 de cada mes avisa si falta cargar monto o pagar (el día 5 aparece además un aviso emergente).
// Persistencia: Firestore (si está disponible) + copia en localStorage.
// ═══════════════════════════════════════════════════════════════════════════
const GF_PLANTILLA_PATH = "vida_personal/_gastos_fijos/plantilla/actual";
function gfMesPath(mid) { return `vida_personal/_gastos_fijos/meses/${mid}`; }
const GF_LS_PLANTILLA = "gf_plantilla_v1";
function gfLsMes(mid) { return `gf_mes_${mid}`; }
const GF_DIA_ALERTA = 5;
const GF_COLOR = "#5FB3A8"; // color de la categoría "Hogar · Gastos fijos" en rankings
const GF_SUGERIDOS = [
  { nombre:"Gas",       emoji:"🔥" },
  { nombre:"Luz",       emoji:"💡" },
  { nombre:"Agua",      emoji:"🚰" },
  { nombre:"Internet",  emoji:"🌐" },
  { nombre:"Celular",   emoji:"📱" },
  { nombre:"Alquiler / Expensas", emoji:"🏢" },
];

function gfLsGet(k) { try { const r = localStorage.getItem(k); return r ? JSON.parse(r) : null; } catch(e) { return null; } }
function gfLsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch(e) {} }

async function gfLeer(path, lsKey, vacio) {
  if (firebaseOk) {
    try {
      const s = await getDoc(doc(db, path));
      if (s.exists()) { const d = s.data(); gfLsSet(lsKey, d); return d; }
    } catch(e) {}
  }
  return gfLsGet(lsKey) || vacio;
}
async function gfEscribir(path, lsKey, data) {
  gfLsSet(lsKey, data);
  if (!firebaseOk) return true;
  try { await setDoc(doc(db, path), data); return true; } catch(e) { return false; }
}

// "15000" · "15.000" · "15.000,50" · "15000,5" → número
function gfMonto(txt) {
  if (txt == null) return 0;
  let s = String(txt).trim().replace(/[$\s]/g, "");
  if (!s) return 0;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = parseFloat(s);
  return isNaN(n) || n < 0 ? 0 : n;
}
function gfFmt(n) { return (n || 0).toLocaleString("es-AR", { minimumFractionDigits:0, maximumFractionDigits:2 }); }
function gfMesAnterior(mid) {
  const [a, m] = mid.split("-").map(Number);
  const d = new Date(a, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function gfMesSiguiente(mid) {
  const [a, m] = mid.split("-").map(Number);
  const d = new Date(a, m, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function gfMesLabel(mid) {
  const [a, m] = mid.split("-").map(Number);
  return `${MESES[m - 1]} ${a}`;
}
function gfNuevoId() { return `gf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`; }

// Lo que se suma al gasto del mes: SOLO lo pagado (con monto). Incluye registros de gastos que luego se archivaron.
function gfTotalPagado(mes) {
  return Object.values(mes?.items || {}).reduce((a, r) => a + (r && r.pagado && r.monto ? r.monto : 0), 0);
}
function gfPagadosLista(mes) {
  return Object.entries(mes?.items || {})
    .filter(([, r]) => r && r.pagado && r.monto)
    .map(([id, r]) => ({ id, nombre:r.nombre || "Gasto fijo", emoji:r.emoji || "🏠", monto:r.monto }))
    .sort((a, b) => b.monto - a.monto);
}

// Resumen del mes a partir de plantilla + registro
function gfResumen(plantilla, mes) {
  const activos = (plantilla?.items || []).filter(f => f.activo !== false);
  const filas = activos.map(f => {
    const r = mes?.items?.[f.id] || {};
    return { ...f, monto:r.monto || 0, pagado:!!r.pagado, fechaPago:r.fechaPago || null };
  });
  const totalPagado = gfTotalPagado(mes);
  const aPagar = filas.filter(f => !f.pagado).reduce((a, f) => a + f.monto, 0);
  const sinMonto = filas.filter(f => !f.monto).length;
  const sinPagar = filas.filter(f => !f.pagado).length;
  return {
    filas, cant:filas.length, totalPagado, aPagar, sinMonto, sinPagar,
    pagados:filas.length - sinPagar,
    completo:filas.length > 0 && sinMonto === 0 && sinPagar === 0,
  };
}

// Alerta: a partir del día 5 si falta algo. Devuelve null si no corresponde.
// Estado de vencimiento de un fijo sin pagar en el mes actual: null | { dias, txt, nivel }
function gfVencimiento(f, hoy) {
  if (!f || f.pagado || !f.vence) return null;
  const h = hoy || new Date();
  const dias = Number(f.vence) - h.getDate();
  if (dias < 0) return { dias, nivel:"vencido", txt:`Venció el ${f.vence}` };
  if (dias === 0) return { dias, nivel:"hoy", txt:"Vence hoy" };
  if (dias <= 3) return { dias, nivel:"pronto", txt:`Vence en ${dias} ${dias === 1 ? "día" : "días"}` };
  return { dias, nivel:"ok", txt:`Vence el ${f.vence}` };
}

function gfAlerta(resumen, hoy) {
  const h = hoy || new Date();
  if (!resumen || resumen.cant === 0 || resumen.completo) return null;
  // Vencimientos: avisan aunque no sea día 5
  const venc = resumen.filas.map(f => ({ f, v:gfVencimiento(f, h) })).filter(x => x.v && x.v.nivel !== "ok");
  if (venc.length) {
    const vencidos = venc.filter(x => x.v.nivel === "vencido");
    return {
      nivel: vencidos.length ? "atrasada" : "hoy",
      titulo: vencidos.length ? "⏰ GASTOS FIJOS VENCIDOS" : "📅 GASTOS FIJOS POR VENCER",
      detalle: venc.map(x => `${x.f.nombre}: ${x.v.txt.toLowerCase()}`).join(" · "),
    };
  }
  if (h.getDate() < GF_DIA_ALERTA) return null;
  const es5 = h.getDate() === GF_DIA_ALERTA;
  const partes = [];
  if (resumen.sinMonto > 0) partes.push(`${resumen.sinMonto} sin monto`);
  if (resumen.sinPagar > 0) partes.push(`${resumen.sinPagar} sin pagar`);
  return {
    nivel: es5 ? "hoy" : "atrasada",
    titulo: es5 ? "📅 HOY ES 5 — GASTOS FIJOS DEL HOGAR" : "⏰ GASTOS FIJOS PENDIENTES DEL MES",
    detalle: partes.join(" · "),
  };
}

// Hook: plantilla + registro del mes (solo lectura, para Selector y Compras)
function useGastosFijos(mid) {
  const [est, setEst] = useState({ cargando:true, plantilla:{ items:[] }, mes:{ items:{} } });
  useEffect(() => {
    let vivo = true;
    Promise.all([
      gfLeer(GF_PLANTILLA_PATH, GF_LS_PLANTILLA, { items:[] }),
      gfLeer(gfMesPath(mid), gfLsMes(mid), { items:{} }),
    ]).then(([p, m]) => {
      if (vivo) setEst({ cargando:false, plantilla:{ items:p.items || [] }, mes:{ items:m.items || {} } });
    }).catch(() => { if (vivo) setEst(e => ({ ...e, cargando:false })); });
    return () => { vivo = false; };
  }, [mid]);
  const resumen = gfResumen(est.plantilla, est.mes);
  return { ...est, resumen, alerta:gfAlerta(resumen) };
}

// Banner de alerta (clickeable)
function GfBanner({ alerta, onClick }) {
  if (!alerta) return null;
  const hoy = alerta.nivel === "hoy";
  return (
    <div onClick={onClick} data-testid="gf-banner"
      style={{ border:`1px solid ${hoy ? G.gold : "#C9724C"}`, background:hoy ? G.goldDim : G.errBg,
        borderRadius:4, padding:"10px 12px", marginBottom:12, cursor:onClick ? "pointer" : "default" }}>
      <div style={{ fontSize:11, fontWeight:700, color:hoy ? G.gold : "#C9724C", letterSpacing:.5,
        fontFamily:"'Courier New',monospace" }}>{alerta.titulo}</div>
      <div style={{ fontSize:11, color:G.textSec, marginTop:3 }}>
        {alerta.detalle}{onClick ? " · Tocá para cargarlos →" : ""}
      </div>
    </div>
  );
}

// Tarjeta de acceso en el selector principal + aviso emergente el día 5
function GfTarjetaSelector({ onAbrir }) {
  const mid = vpMesId();
  const { cargando, resumen, alerta } = useGastosFijos(mid);
  const [aviso, setAviso] = useState(false);
  useEffect(() => {
    if (cargando || !alerta) return;
    const hoy = new Date();
    if (hoy.getDate() !== GF_DIA_ALERTA) return;
    const clave = `gf_aviso_${hoy.getFullYear()}-${hoy.getMonth() + 1}-${hoy.getDate()}`;
    if (!gfLsGet(clave)) setAviso(true);
  }, [cargando, !!alerta]);
  function cerrarAviso(abrir) {
    const hoy = new Date();
    gfLsSet(`gf_aviso_${hoy.getFullYear()}-${hoy.getMonth() + 1}-${hoy.getDate()}`, 1);
    setAviso(false);
    if (abrir) onAbrir();
  }
  const sub = cargando ? "Cargando…"
    : resumen.cant === 0 ? "Cargá tus gastos una sola vez (Gas, Luz, Agua…) →"
    : `${resumen.pagados}/${resumen.cant} pagados · $${gfFmt(resumen.totalPagado)} este mes`;
  const hot = !!alerta;
  return (
    <>
      <div onClick={onAbrir} data-testid="gf-tarjeta"
        style={{ display:"flex", alignItems:"center", gap:10, padding:"11px 12px", marginBottom:20,
          borderRadius:4, cursor:"pointer", background:hot ? (alerta.nivel === "hoy" ? G.goldDim : G.errBg) : G.surf,
          border:`1px solid ${hot ? (alerta.nivel === "hoy" ? G.gold : "#C9724C") : G.border}` }}>
        <span style={{ fontSize:20 }}>🏠</span>
        <div style={{ flex:1, minWidth:0 }}>
          <div style={{ fontSize:11, fontWeight:700, letterSpacing:1, fontFamily:"'Courier New',monospace",
            color:hot ? (alerta.nivel === "hoy" ? G.gold : "#C9724C") : G.textSec }}>
            {hot ? alerta.titulo : "GASTOS FIJOS · HOGAR"}
          </div>
          <div style={{ fontSize:10, color:G.textDim, marginTop:2 }}>{hot ? alerta.detalle : sub}</div>
        </div>
        <span style={{ fontSize:12, color:G.textDim }}>›</span>
      </div>
      {aviso && (
        <div data-testid="gf-modal" style={{ position:"fixed", inset:0, background:"#000000cc", zIndex:999,
          display:"flex", alignItems:"center", justifyContent:"center", padding:20 }}>
          <div style={{ background:G.surf, border:`1px solid ${G.gold}`, borderRadius:6, padding:"20px 18px",
            maxWidth:340, width:"100%", textAlign:"center" }}>
            <div style={{ fontSize:34, marginBottom:8 }}>📅</div>
            <div style={{ fontSize:13, fontWeight:700, color:G.gold, letterSpacing:1,
              fontFamily:"'Courier New',monospace", marginBottom:6 }}>HOY ES 5 · GASTOS FIJOS</div>
            <div style={{ fontSize:12, color:G.textSec, lineHeight:1.5, marginBottom:14 }}>
              Es momento de cargar los montos de {MESES[new Date().getMonth()]} y marcar lo que ya pagaste.
              <div style={{ marginTop:6, color:G.text }}>{alerta?.detalle}</div>
            </div>
            <div style={{ display:"flex", gap:8 }}>
              <button onClick={() => cerrarAviso(false)} style={{ ...S.btn(false, false), flex:1 }}>Más tarde</button>
              <button onClick={() => cerrarAviso(true)} style={{ ...S.btn(true, false), flex:1 }}>Cargar ahora</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

// Totales de varios meses (para historial en Compras)
async function gfCargarMeses(mids) {
  const out = {};
  await Promise.all(mids.map(async mid => {
    const m = await gfLeer(gfMesPath(mid), gfLsMes(mid), { items:{} });
    out[mid] = { total:gfTotalPagado(m), lista:gfPagadosLista(m) };
  }));
  return out;
}

// ─── PANTALLA PRINCIPAL ──────────────────────────────────────────────────────
function VpGastosFijos({ onBack }) {
  const midHoy = vpMesId();
  const [mid, setMid] = useState(midHoy);
  const [plantilla, setPlantilla] = useState({ items:[] });
  const [mes, setMes] = useState({ mid:midHoy, items:{} });
  const [mesAnt, setMesAnt] = useState({ items:{} });
  const [hist, setHist] = useState({});
  const [cargando, setCargando] = useState(true);
  const [vista, setVista] = useState("mes"); // mes | plantilla
  const [aviso, setAviso] = useState(null);   // id del gasto que necesita monto
  const [copiado, setCopiado] = useState(null);
  const [nuevo, setNuevo] = useState({ nombre:"", nCliente:"", notas:"" });
  const [borrar, setBorrar] = useState(null);
  const [save, setSave] = useState("idle");

  useEffect(() => {
    let vivo = true;
    setCargando(true);
    Promise.all([
      gfLeer(GF_PLANTILLA_PATH, GF_LS_PLANTILLA, { items:[] }),
      gfLeer(gfMesPath(mid), gfLsMes(mid), { items:{} }),
      gfLeer(gfMesPath(gfMesAnterior(mid)), gfLsMes(gfMesAnterior(mid)), { items:{} }),
    ]).then(([p, m, a]) => {
      if (!vivo) return;
      setPlantilla({ items:p.items || [] });
      setMes({ mid, items:m.items || {} });
      setMesAnt({ items:a.items || {} });
      setCargando(false);
    });
    return () => { vivo = false; };
  }, [mid]);

  useEffect(() => {
    const mids = [1, 2, 3, 4, 5, 6].map(i => { let x = midHoy; for (let k = 0; k < i; k++) x = gfMesAnterior(x); return x; });
    gfCargarMeses(mids).then(setHist).catch(() => {});
  }, []);

  async function guardarMes(nuevoMes) {
    setMes(nuevoMes); setSave("saving");
    const ok = await gfEscribir(gfMesPath(mid), gfLsMes(mid), { mid, items:nuevoMes.items });
    setSave(ok ? "saved" : "error"); setTimeout(() => setSave("idle"), 1500);
  }
  async function guardarPlantilla(items) {
    setPlantilla({ items }); setSave("saving");
    const ok = await gfEscribir(GF_PLANTILLA_PATH, GF_LS_PLANTILLA, { items });
    setSave(ok ? "saved" : "error"); setTimeout(() => setSave("idle"), 1500);
  }
  function actualizarReg(f, cambios) {
    const prev = mes.items[f.id] || {};
    const reg = { ...prev, nombre:f.nombre, emoji:f.emoji || "🏠", nCliente:f.nCliente || "", ...cambios };
    guardarMes({ ...mes, items:{ ...mes.items, [f.id]:reg } });
  }
  function setMonto(f, txt) {
    const m = gfMonto(txt);
    const prev = mes.items[f.id] || {};
    if ((prev.monto || 0) === m) return;
    actualizarReg(f, m ? { monto:m } : { monto:0, pagado:false, fechaPago:null });
    setAviso(null);
  }
  function togglePagado(f) {
    if (!f.monto) { setAviso(f.id); return; }
    setAviso(null);
    actualizarReg(f, f.pagado ? { pagado:false, fechaPago:null } : { pagado:true, fechaPago:Date.now() });
  }
  function copiarMontosAnteriores() {
    const items = { ...mes.items };
    resumen.filas.forEach(f => {
      const ant = mesAnt.items?.[f.id]?.monto;
      if (!f.monto && ant) {
        items[f.id] = { ...(items[f.id] || {}), nombre:f.nombre, emoji:f.emoji || "🏠", nCliente:f.nCliente || "",
          monto:ant, pagado:false, fechaPago:null };
      }
    });
    guardarMes({ ...mes, items });
  }
  function copiar(f) {
    try { navigator.clipboard && navigator.clipboard.writeText(f.nCliente); } catch(e) {}
    setCopiado(f.id); setTimeout(() => setCopiado(null), 1500);
  }
  function agregarGasto(base) {
    const b = base || nuevo;
    const nombre = (b.nombre || "").trim(); if (!nombre) return;
    const sug = GF_SUGERIDOS.find(s => s.nombre.toLowerCase() === nombre.toLowerCase());
    guardarPlantilla([...plantilla.items, {
      id:gfNuevoId(), nombre, emoji:b.emoji || sug?.emoji || "🏠",
      nCliente:(b.nCliente || "").trim(), notas:(b.notas || "").trim(), activo:true,
    }]);
    setNuevo({ nombre:"", nCliente:"", notas:"" });
  }
  function editarGasto(id, cambios) {
    guardarPlantilla(plantilla.items.map(f => f.id === id ? { ...f, ...cambios } : f));
  }
  function eliminarGasto(id) {
    guardarPlantilla(plantilla.items.filter(f => f.id !== id)); setBorrar(null);
  }

  const resumen = gfResumen(plantilla, mes);
  const esMesActual = mid === midHoy;
  const alerta = esMesActual ? gfAlerta(resumen) : null;
  const ranking = [...resumen.filas].filter(f => f.monto > 0).sort((a, b) => b.monto - a.monto);
  const maxMonto = ranking.length ? ranking[0].monto : 0;
  const totalCargado = resumen.filas.reduce((a, f) => a + f.monto, 0);
  const fila = { display:"flex", alignItems:"center", gap:10 };
  const copiables = resumen.filas.filter(f => !f.monto && mesAnt.items?.[f.id]?.monto).length;

  const encabezado = (titulo) => (
    <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:16 }}>
      <button onClick={vista === "plantilla" ? () => setVista("mes") : onBack} style={S.btn(false, false)}>
        ← {vista === "plantilla" ? "Gastos del mes" : "Volver"}
      </button>
      <div style={{ flex:1, textAlign:"right" }}>
        <span style={{ fontSize:10, padding:"5px 8px", borderRadius:3, letterSpacing:.5,
          background:save === "saving" ? G.goldDim : save === "saved" ? G.okBg : G.surf2,
          color:save === "saving" ? G.gold : save === "saved" ? "#7AB85A" : save === "error" ? "#C9724C" : G.textDim,
          border:`1px solid ${G.border}` }}>
          {save === "saving" ? "GUARDANDO…" : save === "saved" ? "✓ GUARDADO" : save === "error" ? "SOLO LOCAL" : "AUTO"}
        </span>
      </div>
    </div>
  );

  const contenedor = { minHeight:"100vh", background:G.bg, fontFamily:"system-ui,sans-serif",
    padding:"24px 16px 56px", maxWidth:430, margin:"0 auto" };

  // ── VISTA: editar plantilla (se carga una sola vez) ───────────────────────
  if (vista === "plantilla") {
    return (
      <div style={contenedor}>
        {encabezado()}
        <div style={{ textAlign:"center", marginBottom:14 }}>
          <div style={{ fontSize:26 }}>⚙️</div>
          <div style={{ fontSize:14, fontWeight:700, color:G.text, letterSpacing:1, fontFamily:"'Courier New',monospace" }}>
            MIS GASTOS FIJOS
          </div>
          <div style={{ fontSize:10, color:G.textDim, marginTop:4 }}>
            Se cargan una sola vez. Cada mes solo ponés el monto.
          </div>
        </div>

        <div style={{ ...S.card, marginBottom:14 }}>
          <div style={{ fontSize:9, color:G.gold, letterSpacing:2, marginBottom:8 }}>AGREGAR GASTO</div>
          <div style={{ display:"flex", flexWrap:"wrap", gap:5, marginBottom:8 }}>
            {GF_SUGERIDOS.filter(s => !plantilla.items.some(f => f.nombre.toLowerCase() === s.nombre.toLowerCase())).map(s => (
              <button key={s.nombre} onClick={() => setNuevo(n => ({ ...n, nombre:s.nombre }))}
                style={{ fontSize:10, padding:"4px 8px", borderRadius:12, cursor:"pointer",
                  background:G.surf2, color:G.textSec, border:`1px solid ${G.border}` }}>
                {s.emoji} {s.nombre}
              </button>
            ))}
          </div>
          <input value={nuevo.nombre} onChange={e => setNuevo({ ...nuevo, nombre:e.target.value })}
            placeholder="Nombre (ej: Gas)" aria-label="nombre gasto" style={{ ...S.inp(false), marginBottom:6 }}/>
          <input value={nuevo.nCliente} onChange={e => setNuevo({ ...nuevo, nCliente:e.target.value })}
            placeholder="N° de cliente / cuenta" aria-label="numero cliente" style={{ ...S.inp(false), marginBottom:6 }}/>
          <input value={nuevo.notas} onChange={e => setNuevo({ ...nuevo, notas:e.target.value })}
            placeholder="Notas (empresa, vencimiento, débito…)" aria-label="notas gasto" style={{ ...S.inp(false), marginBottom:8 }}/>
          <button onClick={() => agregarGasto()} style={{ ...S.btn(true, !nuevo.nombre.trim()), width:"100%" }}>
            + AGREGAR
          </button>
        </div>

        {plantilla.items.length === 0 && (
          <div style={{ textAlign:"center", color:G.textDim, fontSize:12, padding:20 }}>
            Todavía no cargaste ningún gasto fijo.
          </div>
        )}
        {plantilla.items.map(f => (
          <div key={f.id} style={{ ...S.card, opacity:f.activo === false ? .5 : 1 }}>
            <div style={{ ...fila, marginBottom:6 }}>
              <span style={{ fontSize:18 }}>{f.emoji || "🏠"}</span>
              <input defaultValue={f.nombre} aria-label={`nombre ${f.id}`}
                onBlur={e => e.target.value.trim() && e.target.value !== f.nombre && editarGasto(f.id, { nombre:e.target.value.trim() })}
                style={{ ...S.inp(false), flex:1, fontWeight:600 }}/>
            </div>
            <input defaultValue={f.nCliente || ""} placeholder="N° de cliente" aria-label={`cliente ${f.id}`}
              onBlur={e => e.target.value !== (f.nCliente || "") && editarGasto(f.id, { nCliente:e.target.value.trim() })}
              style={{ ...S.inp(false), marginBottom:6 }}/>
            <input defaultValue={f.notas || ""} placeholder="Notas" aria-label={`notas ${f.id}`}
              onBlur={e => e.target.value !== (f.notas || "") && editarGasto(f.id, { notas:e.target.value.trim() })}
              style={{ ...S.inp(false), marginBottom:6 }}/>
            <input defaultValue={f.vence || ""} placeholder="Día de vencimiento (1 a 31)" aria-label={`vence ${f.id}`}
              type="number" inputMode="numeric" min={1} max={31}
              onBlur={e => {
                const d = parseInt(e.target.value, 10);
                const v = d >= 1 && d <= 31 ? d : null;
                if (v !== (f.vence || null)) editarGasto(f.id, { vence:v });
              }}
              style={{ ...S.inp(false), marginBottom:8 }}/>
            <div style={{ display:"flex", gap:6 }}>
              <button onClick={() => editarGasto(f.id, { activo:f.activo === false })}
                style={{ ...S.btnSm(false), flex:1 }}>
                {f.activo === false ? "▶ Reactivar" : "⏸ Pausar (no aparece)"}
              </button>
              {borrar === f.id
                ? <button onClick={() => eliminarGasto(f.id)}
                    style={{ ...S.btnSm(false), color:"#C9724C", borderColor:"#C9724C" }}>¿Seguro? Eliminar</button>
                : <button onClick={() => setBorrar(f.id)} aria-label={`borrar ${f.id}`}
                    style={{ ...S.btnSm(false), color:G.textDim }}>🗑</button>}
            </div>
          </div>
        ))}
        <div style={{ fontSize:9, color:G.textDim, textAlign:"center", marginTop:8, lineHeight:1.5 }}>
          Pausar oculta el gasto en los meses nuevos. Lo ya pagado en meses anteriores se conserva siempre.
        </div>
      </div>
    );
  }

  // ── VISTA: gastos del mes ─────────────────────────────────────────────────
  return (
    <div style={contenedor}>
      {encabezado()}

      <div style={{ textAlign:"center", marginBottom:12 }}>
        <div style={{ fontSize:28, marginBottom:6 }}>🏠</div>
        <div style={{ fontSize:14, fontWeight:700, color:G.text, letterSpacing:1, fontFamily:"'Courier New',monospace" }}>
          GASTOS FIJOS · HOGAR
        </div>
      </div>

      <div style={{ display:"flex", alignItems:"center", justifyContent:"center", gap:14, marginBottom:14 }}>
        <button onClick={() => setMid(gfMesAnterior(mid))} aria-label="mes anterior" style={S.btnSm(false)}>‹</button>
        <div data-testid="gf-mes" style={{ fontSize:13, fontWeight:600, color:G.gold, minWidth:140, textAlign:"center" }}>
          {gfMesLabel(mid)}
        </div>
        <button onClick={() => !esMesActual && setMid(gfMesSiguiente(mid))} aria-label="mes siguiente"
          style={{ ...S.btnSm(false), opacity:esMesActual ? .3 : 1 }}>›</button>
      </div>

      <GfBanner alerta={alerta}/>

      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8, marginBottom:10 }}>
        <div style={{ border:`1px solid ${G.border}`, borderRadius:4, padding:12, background:G.surf, textAlign:"center" }}>
          <div style={{ fontSize:9, color:G.textDim, letterSpacing:1, marginBottom:4 }}>PAGADO</div>
          <div data-testid="gf-pagado" style={{ fontSize:18, fontWeight:700, color:"#7AB85A" }}>${gfFmt(resumen.totalPagado)}</div>
        </div>
        <div style={{ border:`1px solid ${G.border}`, borderRadius:4, padding:12, background:G.surf, textAlign:"center" }}>
          <div style={{ fontSize:9, color:G.textDim, letterSpacing:1, marginBottom:4 }}>POR PAGAR</div>
          <div data-testid="gf-apagar" style={{ fontSize:18, fontWeight:700, color:resumen.aPagar > 0 ? G.gold : G.textDim }}>
            ${gfFmt(resumen.aPagar)}
          </div>
        </div>
      </div>
      {resumen.cant > 0 && (
        <div style={{ marginBottom:14 }}>
          <div style={{ display:"flex", justifyContent:"space-between", fontSize:10, color:G.textDim, marginBottom:4 }}>
            <span>{resumen.pagados} de {resumen.cant} pagados</span>
            <span>Lo pagado suma a tus gastos del mes 🛒</span>
          </div>
          <div style={{ height:5, background:G.surf2, borderRadius:3, overflow:"hidden" }}>
            <div style={{ width:`${(resumen.pagados / resumen.cant) * 100}%`, height:"100%", background:"#7AB85A" }}/>
          </div>
        </div>
      )}

      {cargando ? (
        <div style={{ textAlign:"center", color:G.textDim, fontSize:11, padding:20, letterSpacing:1,
          fontFamily:"'Courier New',monospace" }}>CARGANDO...</div>
      ) : resumen.cant === 0 ? (
        <div style={{ ...S.card, textAlign:"center", padding:"22px 14px" }}>
          <div style={{ fontSize:12, color:G.textSec, marginBottom:12, lineHeight:1.5 }}>
            Cargá una sola vez tus gastos fijos (Gas, Luz, Agua, Internet…) con su N° de cliente.
            Después, cada mes solo ponés el monto.
          </div>
          <button onClick={() => setVista("plantilla")} style={S.btn(true, false)}>+ CARGAR MIS GASTOS FIJOS</button>
        </div>
      ) : <>
      {copiables > 0 && (
        <button onClick={copiarMontosAnteriores} data-testid="gf-copiar-ant"
          style={{ ...S.btn(false, false), width:"100%", marginBottom:8, borderColor:G.goldMid, color:G.gold }}>
          ⤵ Copiar {copiables} {copiables === 1 ? "monto" : "montos"} de {gfMesLabel(gfMesAnterior(mid))}
        </button>
      )}
      {resumen.filas.map(f => {
        const ant = mesAnt.items?.[f.id]?.monto;
        const venc = esMesActual ? gfVencimiento(f) : null;
        return (
          <div key={f.id} data-testid={`gf-fila-${f.nombre}`}
            style={{ border:`1px solid ${f.pagado ? "#5C8A4A55" : G.border}`, borderRadius:4, padding:"10px 12px",
              marginBottom:6, background:f.pagado ? G.okBg : G.surf }}>
            <div style={fila}>
              <div onClick={() => togglePagado(f)} role="checkbox" aria-checked={f.pagado} aria-label={`pagado ${f.nombre}`}
                style={{ width:20, height:20, borderRadius:3, flexShrink:0, cursor:"pointer", touchAction:"manipulation",
                  border:`1.5px solid ${f.pagado ? "#7AB85A" : G.textDim}`, background:f.pagado ? "#7AB85A" : "transparent",
                  display:"flex", alignItems:"center", justifyContent:"center", fontSize:12, color:G.bg, fontWeight:700 }}>
                {f.pagado ? "✓" : ""}
              </div>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:13, fontWeight:600, color:f.pagado ? G.textSec : G.text }}>
                  {f.emoji || "🏠"} {f.nombre}
                </div>
                {f.nCliente && (
                  <div onClick={() => copiar(f)} style={{ fontSize:10, color:G.textDim, marginTop:1, cursor:"pointer" }}>
                    N° cliente: <span style={{ color:G.textSec, fontFamily:"'Courier New',monospace" }}>{f.nCliente}</span>
                    {" "}<span style={{ color:copiado === f.id ? "#7AB85A" : G.textDim }}>{copiado === f.id ? "✓ copiado" : "⧉"}</span>
                  </div>
                )}
                {f.notas && <div style={{ fontSize:9, color:G.textDim, marginTop:1 }}>{f.notas}</div>}
                {venc && (
                  <div style={{ fontSize:10, marginTop:2, fontWeight:venc.nivel === "ok" ? 400 : 600,
                    color: venc.nivel === "vencido" ? "#C9724C" : venc.nivel === "ok" ? G.textSec : G.gold }}>
                    {venc.nivel === "vencido" ? "🔴 " : venc.nivel === "ok" ? "" : "🟡 "}{venc.txt}
                  </div>
                )}
              </div>
              <input key={`${mid}_${f.id}_${f.monto}`} defaultValue={f.monto || ""} aria-label={`monto ${f.nombre}`}
                onBlur={e => setMonto(f, e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") e.target.blur(); }}
                placeholder={ant ? `ant. $${gfFmt(ant)}` : "$ monto"} type="text" inputMode="decimal"
                style={{ width:92, fontSize:13, padding:"6px 8px", textAlign:"right", border:`1px solid ${aviso === f.id ? "#C9724C" : G.border}`,
                  borderRadius:3, background:G.surf2, color:G.gold, outline:"none", fontFamily:"inherit" }}/>
            </div>
            {aviso === f.id && (
              <div style={{ fontSize:10, color:"#C9724C", marginTop:6 }}>Cargá primero el monto para marcarlo como pagado.</div>
            )}
            {f.pagado && f.fechaPago && (
              <div style={{ fontSize:9, color:G.textDim, marginTop:4 }}>
                Pagado el {vpFechaCorta(f.fechaPago)}
              </div>
            )}
          </div>
        );
      })}
      </>}

      {resumen.cant > 0 && (
        <button onClick={() => setVista("plantilla")} style={{ ...S.btn(false, false), width:"100%", marginTop:6, marginBottom:16 }}>
          ⚙️ Editar mi lista de gastos fijos
        </button>
      )}

      {ranking.length > 0 && (
        <div style={{ ...S.card }}>
          <div style={{ fontSize:9, color:G.gold, letterSpacing:2, marginBottom:10 }}>RANKING DEL MES · FIJOS</div>
          {ranking.map((f, i) => (
            <div key={f.id} style={{ marginBottom:7 }}>
              <div style={{ display:"flex", justifyContent:"space-between", fontSize:11, marginBottom:3 }}>
                <span style={{ color:G.textSec }}>{["I", "II", "III", "IV", "V", "VI", "VII", "VIII"][i] || i + 1} · {f.emoji || "🏠"} {f.nombre}</span>
                <span style={{ color:GF_COLOR, fontWeight:700 }}>${gfFmt(f.monto)}</span>
              </div>
              <div style={{ height:4, background:G.surf2, borderRadius:2 }}>
                <div style={{ width:`${(f.monto / maxMonto) * 100}%`, height:"100%", background:GF_COLOR, borderRadius:2, opacity:f.pagado ? 1 : .45 }}/>
              </div>
            </div>
          ))}
          <div style={{ display:"flex", justifyContent:"space-between", fontSize:11, borderTop:`1px solid ${G.border}`, paddingTop:8, marginTop:4 }}>
            <span style={{ color:G.textSec }}>Total cargado</span>
            <span style={{ color:G.gold, fontWeight:700 }}>${gfFmt(totalCargado)}</span>
          </div>
        </div>
      )}

      {esMesActual && Object.keys(hist).length > 0 && Object.values(hist).some(h => h.total > 0) && (
        <div style={{ ...S.card }}>
          <div style={{ fontSize:9, color:G.gold, letterSpacing:2, marginBottom:8 }}>MESES ANTERIORES</div>
          {Object.keys(hist).sort().reverse().filter(k => hist[k].total > 0).map(k => (
            <div key={k} style={{ display:"flex", justifyContent:"space-between", fontSize:11, padding:"5px 0",
              borderBottom:`1px solid ${G.border}` }}>
              <span onClick={() => setMid(k)} style={{ color:G.textSec, cursor:"pointer" }}>{gfMesLabel(k)}</span>
              <span style={{ color:G.gold, fontWeight:600 }}>${gfFmt(hist[k].total)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}


// ═══════════════════════════════════════════════════════════════════════════
// FINANZAS — ingresos del mes y ahorro.
//  · Ingresos por mes (sueldo, alquiler Ituzaingó, aguinaldo…). Si el mes está vacío
//    se copian del mes anterior (los "únicos", como el aguinaldo, arrancan en 0).
//  · Ahorro del mes = ingresos − fijos pagados − gastos variables (compras + "+ Gasto").
// Persistencia: Firestore + copia en localStorage (igual que gastos fijos).
// ═══════════════════════════════════════════════════════════════════════════
function finIngPath(mid) { return `vida_personal/_finanzas/ingresos/${mid}`; }
function finLsIng(mid) { return `fin_ing_${mid}`; }
const FIN_ING_DEFAULT = [
  { id:"sueldo",    nombre:"Sueldo",             monto:0 },
  { id:"alquiler",  nombre:"Alquiler Ituzaingó", monto:0 },
  { id:"aguinaldo", nombre:"Aguinaldo",          monto:0, unico:true },
];
function finNuevoId() { return `ing_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`; }
function finTotalIngresos(ing) { return (ing?.items || []).reduce((a, it) => a + (it.monto || 0), 0); }

// Ingresos del mes. Si no hay nada guardado, propone los del mes anterior (sin guardar).
async function finLeerIngresos(mid) {
  const actual = await gfLeer(finIngPath(mid), finLsIng(mid), null);
  if (actual && actual.items) return { ...actual, copiado:false };
  const ant = gfMesAnterior(mid);
  const prev = await gfLeer(finIngPath(ant), finLsIng(ant), null);
  if (prev && prev.items && prev.items.length) {
    return { items: prev.items.map(it => ({ ...it, monto: it.unico ? 0 : (it.monto || 0) })), copiado:true, desde:ant };
  }
  return { items: FIN_ING_DEFAULT.map(it => ({ ...it })), copiado:false, nuevo:true };
}
async function finGuardarIngresos(mid, items) {
  const data = { items: items.map(({ id, nombre, monto, unico }) => ({ id, nombre, monto: monto || 0, ...(unico ? { unico:true } : {}) })) };
  const ok = await gfEscribir(finIngPath(mid), finLsIng(mid), data);
  try { window.dispatchEvent(new CustomEvent("fin-ingresos", { detail:{ mid } })); } catch(e) {}
  return ok;
}

// Números del mes: ingresos, gastos y ahorro
async function finCargarMes(mid) {
  const [ing, comp, plantilla, mesF] = await Promise.all([
    finLeerIngresos(mid),
    firebaseOk ? getDoc(doc(db, vpComprasMesPath(mid))).then(sn => sn.exists() ? sn.data() : null).catch(() => null) : Promise.resolve(null),
    gfLeer(GF_PLANTILLA_PATH, GF_LS_PLANTILLA, { items:[] }),
    gfLeer(gfMesPath(mid), gfLsMes(mid), { items:{} }),
  ]);
  const resF = gfResumen({ items: plantilla.items || [] }, { items: mesF.items || {} });
  const ingresos = ing.copiado || ing.nuevo ? 0 : finTotalIngresos(ing);
  const variables = comp?.total || 0;
  const fijosPagados = resF.totalPagado;
  const fijosPendientes = resF.aPagar;
  const ahorro = ingresos - fijosPagados - variables;
  return { mid, ing, ingresos, variables, fijosPagados, fijosPendientes, ahorro,
    ahorroProyectado: ahorro - fijosPendientes, cargaIngresos: !(ing.copiado || ing.nuevo) };
}

function useFinMes(mid) {
  const [st, setSt] = useState({ cargando:true, datos:null });
  const [v, setV] = useState(0);
  useEffect(() => {
    const re = () => setV(x => x + 1);
    window.addEventListener("vp-gasto", re);
    window.addEventListener("fin-ingresos", re);
    return () => { window.removeEventListener("vp-gasto", re); window.removeEventListener("fin-ingresos", re); };
  }, []);
  useEffect(() => {
    let vivo = true;
    finCargarMes(mid).then(d => { if (vivo) setSt({ cargando:false, datos:d }); })
      .catch(() => { if (vivo) setSt({ cargando:false, datos:null }); });
    return () => { vivo = false; };
  }, [mid, v]);
  return st;
}

function finColorAhorro(n) { return n >= 0 ? "#7AB85A" : "#C9724C"; }

// Tarjeta en el selector principal
function FinTarjetaSelector({ onAbrir }) {
  const { cargando, datos } = useFinMes(vpMesId());
  const [meta, setMeta] = useState(null);
  useEffect(() => { finLeerMeta().then(setMeta).catch(() => {}); }, []);
  const falta = meta?.configurada ? finAvisoMeta(datos, meta) : null;
  const sub = cargando ? "Cargando…"
    : !datos ? "Tocá para ver tus números"
    : !datos.cargaIngresos ? "Cargá tus ingresos del mes →"
    : `Ingresos $${gfFmt(datos.ingresos)} · gastado $${gfFmt(datos.fijosPagados + datos.variables)}`;
  return (
    <div onClick={onAbrir} data-testid="fin-tarjeta"
      style={{ display:"flex", alignItems:"center", gap:10, padding:"11px 12px", marginBottom:20, borderRadius:4,
        cursor:"pointer", background:G.surf, border:`1px solid ${G.border}` }}>
      <span style={{ fontSize:20 }}>💰</span>
      <div style={{ flex:1, minWidth:0 }}>
        <div style={{ fontSize:11, fontWeight:700, letterSpacing:1, fontFamily:"'Courier New',monospace", color:G.textSec }}>
          AHORRO DEL MES
        </div>
        <div style={{ fontSize:10, color:G.textSec, marginTop:2 }}>{sub}</div>
        {falta && <div style={{ fontSize:10, color:"#C9724C", marginTop:2 }}>⚠️ ${gfFmt(falta)} debajo de la meta del depto</div>}
      </div>
      {datos?.cargaIngresos && (
        <span style={{ fontSize:15, fontWeight:700, color:finColorAhorro(datos.ahorro) }}>${gfFmt(datos.ahorro)}</span>
      )}
      <span style={{ fontSize:12, color:G.textDim }}>›</span>
    </div>
  );
}

function FinFila({ label, valor, signo, color, fuerte }) {
  return (
    <div style={{ display:"flex", justifyContent:"space-between", padding:"6px 0",
      borderBottom: fuerte ? "none" : `1px solid ${G.border}`, fontSize: fuerte ? 16 : 13 }}>
      <span style={{ color: fuerte ? G.text : G.textSec, fontWeight: fuerte ? 700 : 400 }}>{label}</span>
      <span style={{ color: color || G.text, fontWeight: fuerte ? 700 : 500 }}>{signo || ""}${gfFmt(valor)}</span>
    </div>
  );
}

// ── TOPES POR RUBRO ─────────────────────────────────────────────────────────
// Topes del "Plan agresivo" (plan del depto, dic-2026), agrupados por rubro.
// Semáforo: verde < 80% · amarillo 80–100% · rojo > 100%. "Casa Ituzaingó" no es gasto de vida.
const FIN_TOPES_PATH = "vida_personal/_finanzas/topes/actual";
const FIN_LS_TOPES = "fin_topes_v1";
const FIN_GRUPOS = [
  { id:"comida",      label:"Súper y comida",   emoji:"🛒", sectores:["supermercado","verduleria","carniceria"], tope:380000 },
  { id:"transporte",  label:"Transporte",       emoji:"🚗", sectores:["auto"],                                   tope:90000 },
  { id:"salidas",     label:"Salidas y delivery", emoji:"🎉", sectores:["comida_afuera","salidas"],            tope:80000 },
  { id:"varios",      label:"Varios",           emoji:"📦", sectores:["otros","pendientes"],                     tope:70000 },
  { id:"imprevistos", label:"Imprevistos y salud", emoji:"⚠️", sectores:["imprevistos","salud"],               tope:80000 },
];
const FIN_SECTOR_CASA = "casa_ituzaingo";
const FIN_GASTOS_VIDA_META = 800000;

async function finGastoPorSector(mid) {
  if (!firebaseOk) return {};
  const sm = await getDoc(doc(db, vpComprasMesPath(mid)));
  if (!sm.exists()) return {};
  const sids = Object.keys(sm.data().semanas || {});
  const snaps = await Promise.all(sids.map(sid => getDoc(doc(db, vpComprasSemanaPath(sid)))));
  const tot = {};
  snaps.forEach(sn => {
    if (!sn.exists()) return;
    Object.values(sn.data().dias || {}).forEach(d => (d.items || []).forEach(it => {
      if (it.ts && vpMesId(it.ts) !== mid) return;
      tot[it.sector] = (tot[it.sector] || 0) + (it.monto || 0);
    }));
  });
  return tot;
}
// Topes guardados por rubro; si no hay, los del plan
async function finLeerTopes() {
  const t = await gfLeer(FIN_TOPES_PATH, FIN_LS_TOPES, null);
  const guardados = t?.grupos || null;
  const out = {};
  FIN_GRUPOS.forEach(g => { out[g.id] = guardados && guardados[g.id] != null ? guardados[g.id] : g.tope; });
  return { topes:out, delPlan:!guardados };
}
function finResumenGrupos(gasto, topes) {
  return FIN_GRUPOS.map(g => {
    const gastado = g.sectores.reduce((a, s) => a + (gasto?.[s] || 0), 0);
    const tope = topes?.[g.id] || 0;
    return { ...g, gastado, tope, ratio: tope ? gastado / tope : 0 };
  });
}
function finGastosVida(gasto) {
  return Object.entries(gasto || {}).reduce((a, [s, v]) => s === FIN_SECTOR_CASA ? a : a + v, 0);
}
function finSemaforo(gastado, tope) {
  if (!tope) return { color:G.textDim, emoji:"⚪" };
  const r = gastado / tope;
  if (r > 1) return { color:"#C9724C", emoji:"🔴" };
  if (r >= .8) return { color:G.gold, emoji:"🟡" };
  return { color:"#7AB85A", emoji:"🟢" };
}

function FinTopes({ mid }) {
  const [topes, setTopes] = useState(null);
  const [gasto, setGasto] = useState(null);
  const [editando, setEditando] = useState(false);
  const [form, setForm] = useState({});
  const [v, setV] = useState(0);
  useEffect(() => {
    const re = () => setV(x => x + 1);
    window.addEventListener("vp-gasto", re);
    return () => window.removeEventListener("vp-gasto", re);
  }, []);
  useEffect(() => { finLeerTopes().then(t => setTopes(t.topes)).catch(() => setTopes({})); }, []);
  useEffect(() => {
    let vivo = true; setGasto(null);
    finGastoPorSector(mid).then(g => { if (vivo) setGasto(g); }).catch(() => { if (vivo) setGasto({}); });
    return () => { vivo = false; };
  }, [mid, v]);

  function abrirEdicion() {
    const f = {};
    FIN_GRUPOS.forEach(g => { f[g.id] = topes?.[g.id] ? gfFmt(topes[g.id]) : ""; });
    setForm(f); setEditando(true);
  }
  async function guardar() {
    const t = {};
    FIN_GRUPOS.forEach(g => { t[g.id] = gfMonto(form[g.id]); });
    await gfEscribir(FIN_TOPES_PATH, FIN_LS_TOPES, { grupos:t });
    setTopes(t); setEditando(false);
    try { window.dispatchEvent(new CustomEvent("vp-avisos")); } catch(e) {}
  }

  const filas = topes && gasto ? finResumenGrupos(gasto, topes) : [];
  const vida = finGastosVida(gasto);
  const casa = gasto?.[FIN_SECTOR_CASA] || 0;

  return (
    <div style={{ ...S.card, padding:"14px" }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", marginBottom:10 }}>
        <div style={{ fontSize:9, color:G.gold, letterSpacing:2 }}>TOPES POR RUBRO</div>
        {!editando && topes && (
          <button onClick={abrirEdicion}
            style={{ background:"none", border:"none", color:G.textSec, fontSize:11, textDecoration:"underline", cursor:"pointer" }}>Editar</button>
        )}
      </div>
      {editando ? (
        <>
          {FIN_GRUPOS.map(g => (
            <div key={g.id} style={{ display:"flex", alignItems:"center", gap:8, marginBottom:6 }}>
              <span style={{ flex:1, fontSize:13, color:G.text }}>{g.emoji} {g.label}</span>
              <input value={form[g.id] || ""} inputMode="decimal" placeholder="Sin tope"
                onChange={e => setForm(f => ({ ...f, [g.id]: e.target.value }))}
                style={{ ...S.inp(false), width:120, fontSize:14, textAlign:"right" }}/>
            </div>
          ))}
          <div style={{ fontSize:10, color:G.textSec, margin:"6px 0 10px", lineHeight:1.5 }}>
            Plan agresivo: súper $380.000 · transporte $90.000 · salidas $80.000 · varios $70.000 · imprevistos $80.000.
          </div>
          <div style={{ display:"flex", gap:8 }}>
            <button onClick={() => setEditando(false)} style={{ ...S.btn(false, false), flex:1 }}>Cancelar</button>
            <button onClick={guardar} style={{ ...S.btn(true, false), flex:2, padding:"12px" }}>Guardar topes</button>
          </div>
        </>
      ) : gasto === null || topes === null ? (
        <div style={{ fontSize:12, color:G.textSec }}>Cargando…</div>
      ) : (
        <>
          <div style={{ display:"flex", justifyContent:"space-between", fontSize:13, marginBottom:4 }}>
            <span style={{ color:G.text, fontWeight:600 }}>Gastos de vida</span>
            <span style={{ color: vida > FIN_GASTOS_VIDA_META ? "#C9724C" : G.text, fontWeight:700 }}>
              ${gfFmt(vida)} <span style={{ color:G.textSec, fontWeight:400 }}>/ ${gfFmt(FIN_GASTOS_VIDA_META)}</span>
            </span>
          </div>
          {casa > 0 && <div style={{ fontSize:10, color:G.textSec, marginBottom:6 }}>Aparte, casa de Ituzaingó: ${gfFmt(casa)}</div>}
          <div style={{ height:1, background:G.border, margin:"8px 0 10px" }}/>
          {filas.map(f => {
            const sem = finSemaforo(f.gastado, f.tope);
            const pct = f.tope ? Math.min(100, f.gastado / f.tope * 100) : 0;
            return (
              <div key={f.id} style={{ marginBottom:10 }}>
                <div style={{ display:"flex", justifyContent:"space-between", fontSize:12, marginBottom:4 }}>
                  <span style={{ color:G.text }}>{f.tope ? sem.emoji : ""} {f.emoji} {f.label}</span>
                  <span style={{ color:sem.color === G.textDim ? G.textSec : sem.color, fontWeight:600 }}>
                    ${gfFmt(f.gastado)}{f.tope ? <span style={{ color:G.textSec, fontWeight:400 }}> / ${gfFmt(f.tope)}</span> : ""}
                  </span>
                </div>
                {f.tope > 0 && (
                  <div style={{ height:6, background:G.surf2, borderRadius:3, overflow:"hidden" }}>
                    <div style={{ width:`${pct}%`, height:"100%", background:sem.color }}/>
                  </div>
                )}
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}

// ── META DEPTO (plan dic-2026: conservar Ituzaingó, segunda vivienda) ─────────
// Meta USD 17.000 a junio 2028, hito USD 12.400 a diciembre 2027.
// El progreso se mide en dólares comprados, cada compra con su tipo de cambio.
const FIN_META_PATH = "vida_personal/_finanzas/meta/actual";
const FIN_LS_META = "fin_meta_v1";
const FIN_DOLARES_PATH = "vida_personal/_finanzas/dolares/lista";
const FIN_LS_DOLARES = "fin_dolares_v1";
const FIN_CRONO_PATH = "vida_personal/_finanzas/cronograma/estado";
const FIN_LS_CRONO = "fin_crono_v1";
const FIN_META_VERSION = 2;
const FIN_META_DEFAULT = {
  version:FIN_META_VERSION, objetivoUSD:17000, fechaObjetivo:"2028-06", hitoUSD:12400, fechaHito:"2027-12",
  usdInicial:0, tipoCambio:1650, metaMensual:1500000, mesInicio:"2027-01",
  diaCobroSueldo:1, diaCobroAlquiler:10, ahorroInicial:0,
};
// Cronograma del plan: dólares acumulados esperados y tareas de cada mes
const FIN_CRONOGRAMA = [
  { mid:"2027-01", usd:1300, tareas:[
    { id:"c01a", txt:"Pasar el sueldo a Banco Nación" },
    { id:"c01b", txt:"Preguntar en Nación y Provincia las 4 preguntas del plan" },
    { id:"c01c", txt:"Declarar el alquiler de Ituzaingó en ARCA con un contador" },
    { id:"c01d", txt:"Cargar topes y meta en la app" } ] },
  { mid:"2027-02", usd:2200, tareas:[
    { id:"c02a", txt:"Revisar la Central de Deudores del BCRA" },
    { id:"c02b", txt:"Ordenar papeles de la casa: escritura, impuestos al día, sin deudas" } ] },
  { mid:"2027-03", usd:3100, tareas:[ { id:"c03a", txt:"Decidir camino 1 (segunda vivienda) o 2 (garantía de la casa)" } ] },
  { mid:"2027-04", usd:4000, tareas:[ { id:"c04a", txt:"Recorrer Haedo, Ramos Mejía, El Palomar, Villa Ballester y San Andrés" } ] },
  { mid:"2027-05", usd:4900, tareas:[ { id:"c05a", txt:"Anotar precios reales de cierre de monoambientes y 2 ambientes" } ] },
  { mid:"2027-06", usd:6400, tareas:[ { id:"c06a", txt:"Aguinaldo entero a dólares" }, { id:"c06b", txt:"Revisión de mitad de plan" } ] },
  { mid:"2027-07", usd:7300, tareas:[] },
  { mid:"2027-08", usd:8200, tareas:[] },
  { mid:"2027-09", usd:9100, tareas:[ { id:"c09a", txt:"Si vas por el camino 2: tasar la casa y buscar dpto" }, { id:"c09b", txt:"Pedir presupuesto a una escribanía" } ] },
  { mid:"2027-10", usd:10000, tareas:[] },
  { mid:"2027-11", usd:10900, tareas:[] },
  { mid:"2027-12", usd:12400, tareas:[ { id:"c12a", txt:"Aguinaldo a dólares" }, { id:"c12b", txt:"Hito: USD 12.400" } ] },
  { mid:"2028-01", usd:13300, tareas:[ { id:"c13a", txt:"Publicar Ituzaingó para el próximo inquilino" } ] },
  { mid:"2028-02", usd:14200, tareas:[ { id:"c14a", txt:"Simular el crédito con el alquiler nuevo" } ] },
  { mid:"2028-03", usd:15100, tareas:[ { id:"c15a", txt:"Arreglos mínimos en la casa" }, { id:"c15b", txt:"Contrato nuevo por escrito y declarado" } ] },
  { mid:"2028-04", usd:16000, tareas:[ { id:"c16a", txt:"Pedir la aprobación en Banco Nación con el contrato nuevo" }, { id:"c16b", txt:"Buscar dptos aptos crédito" } ] },
  { mid:"2028-05", usd:16900, tareas:[ { id:"c17a", txt:"Reservar el dpto elegido; el banco tasa y aprueba" } ] },
  { mid:"2028-06", usd:17500, tareas:[ { id:"c18a", txt:"Aguinaldo para los gastos de escritura" }, { id:"c18b", txt:"Escriturar y mudarte" } ] },
];
function finCronoMes(mid) { return FIN_CRONOGRAMA.find(c => c.mid === mid) || null; }
// Dólares esperados a fin de un mes según el cronograma (0 antes de empezar)
function finCurvaUSD(mid) {
  if (mid < FIN_CRONOGRAMA[0].mid) return 0;
  let ult = 0;
  for (const c of FIN_CRONOGRAMA) { if (c.mid <= mid) ult = c.usd; }
  return ult;
}

async function finLeerMeta() {
  const m = await gfLeer(FIN_META_PATH, FIN_LS_META, null);
  const actualizada = !!m && m.version === FIN_META_VERSION;
  // Si es la meta vieja (v1), se muestran los valores del plan nuevo hasta que se guarde
  return { ...FIN_META_DEFAULT, ...(actualizada ? m : {}), usdInicial: m?.usdInicial || 0,
    ahorroInicial: m?.ahorroInicial || 0, configurada: actualizada, vieja: !!m && !actualizada };
}
async function finGuardarMeta(meta) {
  const { configurada, vieja, ...data } = meta;
  const ok = await gfEscribir(FIN_META_PATH, FIN_LS_META, { ...data, version:FIN_META_VERSION });
  try { window.dispatchEvent(new CustomEvent("vp-avisos")); } catch(e) {}
  return ok;
}
async function finLeerDolares() {
  const d = await gfLeer(FIN_DOLARES_PATH, FIN_LS_DOLARES, { items:[] });
  return (d.items || []).slice().sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
}
async function finGuardarDolares(items) {
  const ok = await gfEscribir(FIN_DOLARES_PATH, FIN_LS_DOLARES, { items });
  try { window.dispatchEvent(new CustomEvent("vp-avisos")); } catch(e) {}
  return ok;
}
async function finLeerCrono() {
  const c = await gfLeer(FIN_CRONO_PATH, FIN_LS_CRONO, { hechas:{} });
  return c.hechas || {};
}
function finUsdTotal(meta, dolares) {
  return (meta?.usdInicial || 0) + (dolares || []).reduce((a, d) => a + (d.usd || 0), 0);
}
// Dólares acumulados a fin de cada mes (con la compra registrada en ese mes)
function finUsdHasta(meta, dolares, mid) {
  return (meta?.usdInicial || 0) + (dolares || []).filter(d => (d.fecha || "").slice(0, 7) <= mid).reduce((a, d) => a + (d.usd || 0), 0);
}
function finMesesDesde(desde, hasta) {
  const out = []; let m = desde;
  while (m <= hasta && out.length < 48) { out.push(m); m = gfMesSiguiente(m); }
  return out;
}
// Aviso del mes en curso: compara el ahorro en pesos (pagando los fijos que faltan) con lo que hay que separar
function finAvisoMeta(datos, meta) {
  if (!datos?.cargaIngresos || !meta?.metaMensual) return null;
  const falta = meta.metaMensual - datos.ahorroProyectado;
  return falta > 0 ? falta : null;
}
function finUsdFmt(n) { return `USD ${gfFmt(Math.round(n || 0))}`; }

// Gráfico: dólares acumulados reales contra la curva del cronograma
function FinGraficoCurva({ meta, dolares }) {
  const hoy = vpMesId();
  const meses = finMesesDesde(meta.mesInicio, meta.fechaObjetivo);
  if (meses.length < 2) return null;
  const W = 320, H = 150, P = 24;
  const maxY = Math.max(meta.objetivoUSD, FIN_CRONOGRAMA[FIN_CRONOGRAMA.length - 1].usd, finUsdTotal(meta, dolares)) * 1.05;
  const x = i => P + i * (W - P - 6) / (meses.length - 1);
  const y = v => H - P - (v / maxY) * (H - P - 8);
  const curva = meses.map((m, i) => `${x(i)},${y(finCurvaUSD(m))}`).join(" ");
  const reales = meses.filter(m => m <= hoy).map((m, i) => `${x(i)},${y(finUsdHasta(meta, dolares, m))}`).join(" ");
  const iHito = meses.indexOf(meta.fechaHito);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width:"100%", height:"auto", display:"block" }}>
      <line x1={P} y1={y(meta.objetivoUSD)} x2={W - 6} y2={y(meta.objetivoUSD)} stroke={G.border} strokeDasharray="3 3"/>
      <text x={P} y={y(meta.objetivoUSD) - 3} fontSize="8" fill={G.textSec}>meta {finUsdFmt(meta.objetivoUSD)}</text>
      <polyline points={curva} fill="none" stroke={G.gold} strokeWidth="1.5" strokeDasharray="4 3"/>
      {reales && <polyline points={reales} fill="none" stroke="#7AB85A" strokeWidth="2.5"/>}
      {iHito >= 0 && <circle cx={x(iHito)} cy={y(meta.hitoUSD)} r="3" fill={G.gold}/>}
      <line x1={P} y1={H - P} x2={W - 6} y2={H - P} stroke={G.border}/>
      {meses.map((m, i) => (i % 3 === 0 || i === meses.length - 1) && (
        <text key={m} x={x(i)} y={H - P + 11} fontSize="8" fill={G.textSec} textAnchor="middle">
          {MESES[Number(m.slice(5)) - 1].slice(0, 3)}{m.slice(5) === "01" || i === 0 ? ` ${m.slice(2, 4)}` : ""}
        </text>
      ))}
    </svg>
  );
}

function VpMetaDepto() {
  const [meta, setMeta] = useState(null);
  const [dolares, setDolares] = useState(null);
  const [hechas, setHechas] = useState({});
  const [form, setForm] = useState(null);
  const [editando, setEditando] = useState(false);
  const [estado, setEstado] = useState("idle");
  const [compra, setCompra] = useState({ usd:"", tc:"", fecha:grHoyISO(), nota:"" });
  const [errCompra, setErrCompra] = useState("");
  const [verTodo, setVerTodo] = useState(false);
  const [borrar, setBorrar] = useState(null);
  const midHoy = vpMesId();

  useEffect(() => {
    Promise.all([finLeerMeta(), finLeerDolares(), finLeerCrono()]).then(([m, d, c]) => {
      setMeta(m); setDolares(d); setHechas(c);
      setCompra(x => ({ ...x, tc: gfFmt(m.tipoCambio) }));
    }).catch(() => { setMeta({ ...FIN_META_DEFAULT }); setDolares([]); });
  }, []);
  useEffect(() => {
    if (meta && editando) setForm({
      objetivoUSD: gfFmt(meta.objetivoUSD), fechaObjetivo: meta.fechaObjetivo,
      hitoUSD: gfFmt(meta.hitoUSD), fechaHito: meta.fechaHito,
      usdInicial: meta.usdInicial ? gfFmt(meta.usdInicial) : "", tipoCambio: gfFmt(meta.tipoCambio),
      metaMensual: gfFmt(meta.metaMensual), mesInicio: meta.mesInicio,
      diaCobroSueldo: String(meta.diaCobroSueldo || ""), diaCobroAlquiler: String(meta.diaCobroAlquiler || ""),
    });
  }, [editando]);

  const mesOk = v => /^\d{4}-\d{2}$/.test(v || "");
  const diaOk = (v, def) => { const d = parseInt(v, 10); return d >= 1 && d <= 31 ? d : def; };

  async function guardarMeta(nuevaParcial) {
    setEstado("saving");
    const nueva = { ...meta, ...nuevaParcial };
    const ok = await finGuardarMeta(nueva);
    setEstado(ok ? "idle" : "error");
    if (ok) { setMeta({ ...nueva, configurada:true, vieja:false }); setEditando(false); }
  }
  function guardarForm() {
    guardarMeta({
      objetivoUSD: gfMonto(form.objetivoUSD) || FIN_META_DEFAULT.objetivoUSD,
      fechaObjetivo: mesOk(form.fechaObjetivo) ? form.fechaObjetivo : FIN_META_DEFAULT.fechaObjetivo,
      hitoUSD: gfMonto(form.hitoUSD), fechaHito: mesOk(form.fechaHito) ? form.fechaHito : FIN_META_DEFAULT.fechaHito,
      usdInicial: gfMonto(form.usdInicial), tipoCambio: gfMonto(form.tipoCambio) || FIN_META_DEFAULT.tipoCambio,
      metaMensual: gfMonto(form.metaMensual), mesInicio: mesOk(form.mesInicio) ? form.mesInicio : FIN_META_DEFAULT.mesInicio,
      diaCobroSueldo: diaOk(form.diaCobroSueldo, 1), diaCobroAlquiler: diaOk(form.diaCobroAlquiler, 10),
    });
  }
  async function registrarCompra() {
    const usd = gfMonto(compra.usd), tc = gfMonto(compra.tc);
    if (!usd) { setErrCompra("Poné cuántos dólares compraste"); return; }
    if (!tc) { setErrCompra("Poné el tipo de cambio"); return; }
    if (!compra.fecha || compra.fecha > grHoyISO()) { setErrCompra("La fecha no puede ser futura"); return; }
    setErrCompra("");
    const item = { id:`usd_${Date.now()}`, fecha:compra.fecha, usd, tc, ars:Math.round(usd * tc), nota:compra.nota.trim() };
    const lista = [item, ...(dolares || [])].sort((a, b) => (a.fecha < b.fecha ? 1 : -1));
    setDolares(lista);
    const ok = await finGuardarDolares(lista);
    if (!ok) setErrCompra("Quedó guardado solo en este celu. Revisá la conexión");
    setCompra({ usd:"", tc:gfFmt(tc), fecha:grHoyISO(), nota:"" });
    if (tc !== meta.tipoCambio) { const m = { ...meta, tipoCambio:tc }; setMeta(m); if (meta.configurada) finGuardarMeta(m); }
  }
  async function borrarCompra(id) {
    const lista = (dolares || []).filter(d => d.id !== id);
    setDolares(lista); setBorrar(null);
    await finGuardarDolares(lista);
  }
  async function toggleTarea(id) {
    const n = { ...hechas, [id]: !hechas[id] };
    if (!n[id]) delete n[id];
    setHechas(n);
    await gfEscribir(FIN_CRONO_PATH, FIN_LS_CRONO, { hechas:n });
    try { window.dispatchEvent(new CustomEvent("vp-avisos")); } catch(e) {}
  }

  if (!meta || dolares === null) return <div style={{ fontSize:12, color:G.textSec, textAlign:"center", padding:20 }}>Cargando…</div>;

  const total = finUsdTotal(meta, dolares);
  const pct = meta.objetivoUSD > 0 ? Math.max(0, Math.min(100, total / meta.objetivoUSD * 100)) : 0;
  const esperado = finCurvaUSD(midHoy);
  const dif = total - esperado;
  const falta = Math.max(0, meta.objetivoUSD - total);
  const usdMes = (dolares || []).filter(d => (d.fecha || "").slice(0, 7) === midHoy).reduce((a, d) => a + d.usd, 0);
  const pendientesCrono = FIN_CRONOGRAMA.filter(c => c.mid <= midHoy)
    .flatMap(c => c.tareas.map(t => ({ ...t, mid:c.mid }))).filter(t => !hechas[t.id]);
  const proximo = FIN_CRONOGRAMA.find(c => c.mid > midHoy && c.tareas.length);

  const campo = (k, label, ph, tipo) => (
    <div style={{ marginBottom:10 }}>
      <div style={{ fontSize:10, color:G.textSec, marginBottom:4 }}>{label}</div>
      <input value={form?.[k] ?? ""} placeholder={ph} type={tipo || "text"} inputMode={tipo ? undefined : "decimal"}
        onChange={e => setForm(f => ({ ...f, [k]: e.target.value }))}
        style={{ ...S.inp(false), width:"100%", boxSizing:"border-box", fontSize:15, colorScheme:"dark" }}/>
    </div>
  );
  const linkBtn = { background:"none", border:"none", color:G.textSec, fontSize:11, textDecoration:"underline", cursor:"pointer" };

  if (editando && form) return (
    <div style={{ ...S.card, padding:"14px" }}>
      <div style={{ fontSize:9, color:G.gold, letterSpacing:2, marginBottom:10 }}>CONFIGURAR META</div>
      {campo("objetivoUSD", "Meta en dólares (anticipo + gastos)", "17.000")}
      {campo("fechaObjetivo", "Para cuándo", "2028-06", "month")}
      {campo("hitoUSD", "Hito intermedio (USD)", "12.400")}
      {campo("fechaHito", "Fecha del hito", "2027-12", "month")}
      {campo("usdInicial", "Dólares que ya tenías para el depto", "0")}
      {campo("tipoCambio", "Tipo de cambio de referencia ($ por USD)", "1.650")}
      {campo("metaMensual", "Ahorro a separar por mes ($)", "1.500.000")}
      {campo("mesInicio", "Mes de inicio del plan", "2027-01", "month")}
      {campo("diaCobroSueldo", "Día de cobro del sueldo", "1")}
      {campo("diaCobroAlquiler", "Día de cobro del alquiler de Ituzaingó", "10")}
      <div style={{ display:"flex", gap:8 }}>
        <button onClick={() => setEditando(false)} style={{ ...S.btn(false, false), flex:1 }}>Cancelar</button>
        <button onClick={guardarForm} disabled={estado === "saving"} style={{ ...S.btn(true, false), flex:2, padding:"12px" }}>
          {estado === "saving" ? "Guardando…" : estado === "error" ? "Error, reintentar" : "Guardar meta"}
        </button>
      </div>
      <div style={{ fontSize:10, color:G.textSec, marginTop:10, lineHeight:1.5 }}>
        El fondo de emergencia ($4.000.000) no va acá. Los días de cobro se usan para los avisos.
      </div>
    </div>
  );

  return (
    <>
      {!meta.configurada && (
        <div style={{ ...S.card, background:G.goldDim, border:`1px solid ${G.gold}`, padding:"12px" }}>
          <div style={{ fontSize:12, color:G.gold, fontWeight:600 }}>
            {meta.vieja ? "Tu plan cambió" : "Plan del depto"}: USD 17.000 a junio 2028, conservando Ituzaingó
          </div>
          <div style={{ fontSize:11, color:G.textSec, margin:"4px 0 10px" }}>
            Hito de USD 12.400 a diciembre 2027 y $1.500.000 por mes. Revisá tus días de cobro.
          </div>
          <div style={{ display:"flex", gap:8 }}>
            <button onClick={() => setEditando(true)} style={{ ...S.btn(false, false), flex:1 }}>Ajustar</button>
            <button onClick={() => guardarMeta({})} style={{ ...S.btn(true, false), flex:2 }}>Usar el plan</button>
          </div>
        </div>
      )}

      <div style={{ ...S.card, padding:"14px" }}>
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"baseline", marginBottom:8 }}>
          <div style={{ fontSize:9, color:G.gold, letterSpacing:2 }}>DÓLARES PARA EL DEPTO</div>
          <button onClick={() => setEditando(true)} style={linkBtn}>Editar meta</button>
        </div>
        <div style={{ display:"flex", alignItems:"baseline", gap:8 }}>
          <div style={{ fontSize:26, fontWeight:700, color:G.text }}>{finUsdFmt(total)}</div>
          <div style={{ fontSize:12, color:G.textSec }}>de {gfFmt(meta.objetivoUSD)} · {Math.round(pct)}%</div>
        </div>
        <div style={{ height:10, background:G.surf2, borderRadius:5, overflow:"hidden", margin:"8px 0 10px" }}>
          <div style={{ width:`${pct}%`, height:"100%", background:G.gold, transition:"width .4s" }}/>
        </div>
        {esperado > 0 && (
          <div style={{ fontSize:12, color: dif >= 0 ? "#7AB85A" : "#C9724C", fontWeight:600, marginBottom:6 }}>
            {dif >= 0 ? `✓ Vas ${finUsdFmt(dif)} adelante del cronograma` : `⚠️ Vas ${finUsdFmt(-dif)} atrás del cronograma`}
            <span style={{ color:G.textSec, fontWeight:400 }}> (esperado a fin de mes: {finUsdFmt(esperado)})</span>
          </div>
        )}
        <div style={{ fontSize:11, color:G.textSec, lineHeight:1.6 }}>
          Este mes compraste {finUsdFmt(usdMes)}. Faltan {finUsdFmt(falta)} para {gfMesLabel(meta.fechaObjetivo)}.
          {meta.hitoUSD > 0 && <> Hito: {finUsdFmt(meta.hitoUSD)} en {gfMesLabel(meta.fechaHito)}{total >= meta.hitoUSD ? " ✓" : ""}.</>}
        </div>
      </div>

      {/* Registrar compra de dólares */}
      <div style={{ ...S.card, padding:"14px" }}>
        <div style={{ fontSize:9, color:G.gold, letterSpacing:2, marginBottom:10 }}>REGISTRAR COMPRA DE DÓLARES</div>
        <div style={{ display:"flex", gap:6, marginBottom:8 }}>
          <div style={{ flex:1 }}>
            <div style={{ fontSize:10, color:G.textSec, marginBottom:4 }}>Dólares</div>
            <input value={compra.usd} inputMode="decimal" placeholder="900" onChange={e => setCompra(c => ({ ...c, usd:e.target.value }))}
              style={{ ...S.inp(false), width:"100%", boxSizing:"border-box", fontSize:16 }}/>
          </div>
          <div style={{ flex:1 }}>
            <div style={{ fontSize:10, color:G.textSec, marginBottom:4 }}>Tipo de cambio</div>
            <input value={compra.tc} inputMode="decimal" placeholder="1.650" onChange={e => setCompra(c => ({ ...c, tc:e.target.value }))}
              style={{ ...S.inp(false), width:"100%", boxSizing:"border-box", fontSize:16 }}/>
          </div>
        </div>
        <div style={{ display:"flex", gap:6, marginBottom:8 }}>
          <input value={compra.nota} placeholder="Nota (MEP, oficial…)" onChange={e => setCompra(c => ({ ...c, nota:e.target.value }))}
            style={{ ...S.inp(false), flex:2, fontSize:14 }}/>
          <input type="date" value={compra.fecha} max={grHoyISO()} onChange={e => setCompra(c => ({ ...c, fecha:e.target.value }))}
            style={{ ...S.inp(false), flex:1, fontSize:13, colorScheme:"dark" }}/>
        </div>
        {gfMonto(compra.usd) > 0 && gfMonto(compra.tc) > 0 && (
          <div style={{ fontSize:11, color:G.textSec, marginBottom:8 }}>= ${gfFmt(Math.round(gfMonto(compra.usd) * gfMonto(compra.tc)))} en pesos</div>
        )}
        <button onClick={registrarCompra} style={{ ...S.btn(true, false), width:"100%", padding:"12px" }}>Guardar compra</button>
        {errCompra && <div style={{ fontSize:12, color:"#C9724C", marginTop:8, textAlign:"center" }}>{errCompra}</div>}
        {dolares.length > 0 && (
          <div style={{ marginTop:12 }}>
            {(verTodo ? dolares : dolares.slice(0, 4)).map(d => (
              <div key={d.id} style={{ display:"flex", alignItems:"center", gap:8, fontSize:12, padding:"6px 0", borderTop:`1px solid ${G.border}` }}>
                <span style={{ color:G.textSec, width:44 }}>{d.fecha.slice(8)}/{d.fecha.slice(5, 7)}</span>
                <span style={{ flex:1, color:G.text }}>{finUsdFmt(d.usd)} <span style={{ color:G.textSec }}>a ${gfFmt(d.tc)}{d.nota ? ` · ${d.nota}` : ""}</span></span>
                {borrar === d.id
                  ? <button onClick={() => borrarCompra(d.id)} style={{ ...linkBtn, color:"#C9724C" }}>¿Borrar?</button>
                  : <button onClick={() => setBorrar(d.id)} aria-label="Borrar compra" style={{ ...linkBtn, textDecoration:"none" }}>🗑</button>}
              </div>
            ))}
            {dolares.length > 4 && (
              <button onClick={() => setVerTodo(v => !v)} style={linkBtn}>{verTodo ? "Ver menos" : `Ver las ${dolares.length} compras`}</button>
            )}
          </div>
        )}
      </div>

      {/* Curva */}
      <div style={{ ...S.card, padding:"14px" }}>
        <div style={{ fontSize:9, color:G.gold, letterSpacing:2, marginBottom:4 }}>TU AHORRO CONTRA EL CRONOGRAMA</div>
        <div style={{ fontSize:10, color:G.textSec, marginBottom:8 }}>
          <span style={{ color:"#7AB85A" }}>━</span> real · <span style={{ color:G.gold }}>╌</span> cronograma · <span style={{ color:G.gold }}>●</span> hito
        </div>
        <FinGraficoCurva meta={meta} dolares={dolares}/>
      </div>

      {/* Cronograma */}
      <div style={{ ...S.card, padding:"14px" }}>
        <div style={{ fontSize:9, color:G.gold, letterSpacing:2, marginBottom:10 }}>TAREAS DEL PLAN</div>
        {pendientesCrono.length === 0 ? (
          <div style={{ fontSize:12, color:"#7AB85A", marginBottom:8 }}>✓ Estás al día con las tareas del plan.</div>
        ) : pendientesCrono.map(t => (
          <div key={t.id} onClick={() => toggleTarea(t.id)} style={{ display:"flex", gap:10, alignItems:"flex-start", padding:"6px 0", cursor:"pointer" }}>
            <div style={{ width:18, height:18, borderRadius:3, border:`1.5px solid ${t.mid < midHoy ? "#C9724C" : G.textSec}`, flexShrink:0, marginTop:1 }}/>
            <div style={{ fontSize:12, color:G.text }}>
              {t.txt}
              <div style={{ fontSize:10, color: t.mid < midHoy ? "#C9724C" : G.textSec }}>{gfMesLabel(t.mid)}{t.mid < midHoy ? " · atrasada" : ""}</div>
            </div>
          </div>
        ))}
        {proximo && (
          <div style={{ fontSize:11, color:G.textSec, marginTop:6 }}>
            Próximo, {gfMesLabel(proximo.mid)}: {proximo.tareas.map(t => t.txt).join(" · ")}
          </div>
        )}
        <details style={{ marginTop:10 }}>
          <summary style={{ fontSize:11, color:G.textSec, cursor:"pointer" }}>Ver el cronograma completo</summary>
          {FIN_CRONOGRAMA.map(c => (
            <div key={c.mid} style={{ padding:"8px 0", borderTop:`1px solid ${G.border}` }}>
              <div style={{ display:"flex", justifyContent:"space-between", fontSize:12 }}>
                <span style={{ color: c.mid === midHoy ? G.gold : G.text, fontWeight:600 }}>{gfMesLabel(c.mid)}</span>
                <span style={{ color:G.textSec }}>{finUsdFmt(c.usd)}</span>
              </div>
              {c.tareas.map(t => (
                <div key={t.id} onClick={() => toggleTarea(t.id)} style={{ fontSize:11, color: hechas[t.id] ? G.textSec : G.text, cursor:"pointer", marginTop:3,
                  textDecoration: hechas[t.id] ? "line-through" : "none" }}>
                  {hechas[t.id] ? "☑" : "☐"} {t.txt}
                </div>
              ))}
            </div>
          ))}
        </details>
      </div>
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// AVISOS — fechas importantes, datos sin cargar y progreso del plan.
// Se calculan en el celu con los datos de la app: panel en el inicio y, si se
// activan, notificaciones del sistema (una vez por aviso por día).
// ═══════════════════════════════════════════════════════════════════════════
const AV_LS_OK = "vp_avisos_ok";        // { fecha, ids:{} } avisos marcados como vistos hoy
const AV_LS_NOTIF = "vp_avisos_notif";  // { fecha, ids:{} } avisos ya notificados hoy
const AV_LS_HITOS = "vp_hitos_vistos";  // hitos de progreso ya festejados
function avLsDia(k) { const v = gfLsGet(k); return v && v.fecha === grHoyISO() ? v : { fecha:grHoyISO(), ids:{} }; }
function avDiasEn(mid) { const [a, m] = mid.split("-").map(Number); return new Date(a, m, 0).getDate(); }

// Último gasto cargado (busca en esta semana y la anterior)
async function avUltimoGasto() {
  if (!firebaseOk) return null;
  const sids = [vpSemanaId(), vpSemanaId(Date.now() - 7 * 864e5), vpSemanaId(Date.now() - 14 * 864e5)];
  const snaps = await Promise.all(sids.map(sid => getDoc(doc(db, vpComprasSemanaPath(sid))).catch(() => null)));
  let ult = 0;
  snaps.forEach(sn => {
    if (!sn || !sn.exists()) return;
    Object.values(sn.data().dias || {}).forEach(d => (d.items || []).forEach(it => { if (it.ts > ult) ult = it.ts; }));
  });
  return ult || null;
}

async function vpCalcularAvisos(ahora) {
  const hoy = ahora || new Date();
  const dia = hoy.getDate(), mid = vpMesId(hoy.getTime()), mes = MESES[hoy.getMonth()];
  const ultimoDia = avDiasEn(mid);
  const seguro = p => p.catch(() => null);
  const [meta, dolares, hechas, fin, topesR, gasto, ultGasto, plantilla, mesF] = await Promise.all([
    seguro(finLeerMeta()), seguro(finLeerDolares()), seguro(finLeerCrono()), seguro(finCargarMes(mid)),
    seguro(finLeerTopes()), seguro(finGastoPorSector(mid)), seguro(avUltimoGasto()),
    seguro(gfLeer(GF_PLANTILLA_PATH, GF_LS_PLANTILLA, { items:[] })), seguro(gfLeer(gfMesPath(mid), gfLsMes(mid), { items:{} })),
  ]);
  const av = [];
  const add = (id, nivel, icono, titulo, detalle, accion) => av.push({ id, nivel, icono, titulo, detalle, accion });
  const m = meta || FIN_META_DEFAULT;

  // Cobros
  const dS = m.diaCobroSueldo || 1, dA = m.diaCobroAlquiler || 10;
  if (dia === dS) add(`cobro_sueldo_${mid}`, "alta", "💵", "Hoy cobrás el sueldo",
    `Cargá el ingreso, separá $${gfFmt(m.metaMensual)} y comprá los dólares.`, "ingresos");
  if (dia === dA) add(`cobro_alq_${mid}`, "alta", "🏡", "Hoy cobrás el alquiler de Ituzaingó",
    "El ingreso extra va entero al ahorro.", "ingresos");
  if (fin && !fin.cargaIngresos && dia >= dS + 2) add(`ingresos_${mid}`, "media", "📝", `Faltan los ingresos de ${mes}`,
    "Sin ingresos no se puede calcular el ahorro del mes.", "ingresos");
  const usdMes = (dolares || []).filter(d => (d.fecha || "").slice(0, 7) === mid).reduce((a, d) => a + d.usd, 0);
  if (mid >= m.mesInicio && !usdMes && dia >= dS + 3) add(`usd_${mid}`, "media", "💲", `Todavía no compraste dólares en ${mes}`,
    "Pagate primero: el día de cobro, dólares y después vivís con lo que queda.", "meta");

  // Aguinaldo (30/6 y 18/12): desde 3 días antes hasta 5 después
  for (const [mm, dd] of [[5, 30], [11, 18]]) {
    const f = new Date(hoy.getFullYear(), mm, dd), diff = Math.round((f - new Date(hoy.getFullYear(), hoy.getMonth(), dia)) / 864e5);
    if (diff <= 3 && diff >= -5) add(`aguinaldo_${hoy.getFullYear()}_${mm}`, diff >= 0 ? "alta" : "media", "🎁",
      diff > 0 ? `El aguinaldo llega en ${diff} ${diff === 1 ? "día" : "días"}` : diff === 0 ? "Hoy se cobra el aguinaldo" : "¿Ya cobraste el aguinaldo?",
      "Va entero a dólares para el depto. Cargalo en ingresos.", "ingresos");
  }

  // Gastos fijos: vencimientos
  if (plantilla && mesF) {
    const al = gfAlerta(gfResumen({ items:plantilla.items || [] }, { items:mesF.items || {} }), hoy);
    if (al) add(`fijos_${grHoyISO()}`, al.nivel === "atrasada" ? "alta" : "media", "🏠", al.titulo.replace(/^[^\wÁ-ú]+/, ""), al.detalle, "fijos");
  }

  // Días sin cargar gastos
  if (ultGasto) {
    const dias = Math.floor((hoy.getTime() - ultGasto) / 864e5);
    if (dias >= 2) add(`sin_gastos_${grHoyISO()}`, dias >= 4 ? "alta" : "media", "⏳", `Hace ${dias} días que no cargás gastos`,
      "Un gasto aproximado sirve más que uno olvidado.", "gasto");
  } else if (firebaseOk && ultGasto === null && fin) {
    add(`sin_gastos_${grHoyISO()}`, "media", "⏳", "No cargaste gastos en las últimas semanas", "Usá el botón + Gasto en el momento.", "gasto");
  }

  // Topes por rubro
  if (topesR && gasto) {
    finResumenGrupos(gasto, topesR.topes).forEach(g => {
      if (!g.tope) return;
      if (g.ratio > 1) add(`tope_${g.id}_${mid}_100`, "alta", "🔴", `${g.label}: pasaste el tope`,
        `$${gfFmt(g.gastado)} de $${gfFmt(g.tope)}. Bajale el tope del mes que viene o frená el rubro.`, "finanzas");
      else if (g.ratio >= .8) add(`tope_${g.id}_${mid}_80`, "media", "🟡", `${g.label}: llegaste al ${Math.round(g.ratio * 100)}% del tope`,
        `Te quedan $${gfFmt(g.tope - g.gastado)} hasta fin de mes.`, "finanzas");
      else if (dia <= 7 && g.ratio > .25) add(`tope_${g.id}_${mid}_sem1`, "media", "🐢", `${g.label}: ya va ${Math.round(g.ratio * 100)}% en la primera semana`,
        "El plan dice frenar este rubro hasta el domingo.", "finanzas");
    });
  }

  // Progreso del plan
  if (meta && dolares) {
    const total = finUsdTotal(m, dolares), esperado = finCurvaUSD(mid);
    if (esperado > 0 && dia >= 20 && total < esperado - 200) add(`atras_${mid}`, "media", "📉", `Vas ${finUsdFmt(esperado - total)} atrás del cronograma`,
      `Esperado a fin de ${mes}: ${finUsdFmt(esperado)}. Tenés ${finUsdFmt(total)}.`, "meta");
    const vistos = gfLsGet(AV_LS_HITOS) || {};
    const hitos = [[.25, "25%"], [.5, "la mitad"], [.75, "75%"], [1, "la meta"]];
    for (const [r, txt] of hitos) {
      const k = `p${r}`;
      if (total >= m.objetivoUSD * r && !vistos[k]) { add(`hito_${k}`, "info", "🎉", `¡Llegaste a ${txt} de la meta del depto!`, `${finUsdFmt(total)} de ${finUsdFmt(m.objetivoUSD)}.`, "meta"); break; }
    }
    if (m.hitoUSD && total >= m.hitoUSD && !vistos.hito) add("hito_hito", "info", "🏁", `¡Hito cumplido: ${finUsdFmt(m.hitoUSD)}!`, "Ya tenés el ahorro previsto para diciembre 2027.", "meta");
  }
  if (meta && !meta.configurada) add("meta_plan", "media", "🏠", "Actualizá la Meta Depto al plan nuevo", "USD 17.000 a junio 2028, con los días de cobro.", "meta");

  // Tareas del cronograma
  if (hechas) {
    const pend = FIN_CRONOGRAMA.filter(c => c.mid <= mid).flatMap(c => c.tareas.map(t => ({ ...t, mid:c.mid }))).filter(t => !hechas[t.id]);
    if (pend.length) add(`crono_${mid}`, pend.some(t => t.mid < mid) ? "alta" : "media", "📋",
      `${pend.length} ${pend.length === 1 ? "tarea pendiente" : "tareas pendientes"} del plan`, pend.slice(0, 2).map(t => t.txt).join(" · "), "meta");
  }

  // Rutinas
  if (hoy.getDay() === 0) add(`domingo_${grHoyISO()}`, "info", "🗓️", "Revisión del domingo",
    "10 minutos: mirá cada rubro contra su tope.", "finanzas");
  if (dia >= ultimoDia - 1) add(`cierre_${mid}`, "media", "📊", `Cierre de ${mes}`,
    "Compará tu ahorro con el cronograma. Si quedaste abajo, bajale el tope al rubro que se pasó.", "meta");
  if (["03", "06", "09", "12"].includes(mid.slice(5)) && dia <= 7 && mid >= m.mesInicio) add(`trimestral_${mid}`, "info", "🔎",
    "Revisión trimestral", "Mirá precios de dptos y la tasa de Nación; ajustá la meta si cambiaron.", "meta");

  const orden = { alta:0, media:1, info:2 };
  return av.sort((a, b) => orden[a.nivel] - orden[b.nivel]);
}

function useAvisos() {
  const [avisos, setAvisos] = useState(null);
  const [v, setV] = useState(0);
  useEffect(() => {
    const re = () => setV(x => x + 1);
    const vis = () => { if (document.visibilityState === "visible") re(); };
    ["vp-gasto", "fin-ingresos", "vp-avisos"].forEach(e => window.addEventListener(e, re));
    document.addEventListener("visibilitychange", vis);
    const t = setInterval(re, 30 * 60 * 1000);
    return () => {
      ["vp-gasto", "fin-ingresos", "vp-avisos"].forEach(e => window.removeEventListener(e, re));
      document.removeEventListener("visibilitychange", vis); clearInterval(t);
    };
  }, []);
  useEffect(() => {
    let vivo = true;
    vpCalcularAvisos().then(a => { if (vivo) setAvisos(a); }).catch(() => { if (vivo) setAvisos([]); });
    return () => { vivo = false; };
  }, [v]);
  return avisos;
}

// Service worker + notificaciones del sistema
const AV_MAX_DIA = 3;
// Ícono de la notificación según el emoji del aviso (public/av/<código>.png)
const AV_ICONOS = ["1f381","1f389","1f3c1","1f3e0","1f3e1","1f422","1f4b2","1f4b5","1f4c9","1f4ca","1f4cb","1f4dd","1f50e","1f514","1f534","1f5d3","1f7e1","23f3"];
function avIcono(emoji) {
  const cp = emoji ? emoji.codePointAt(0).toString(16) : "";
  return AV_ICONOS.includes(cp) ? `/av/${cp}.png` : "/av/1f514.png";
}
function avSoportaNotif() { return typeof window !== "undefined" && "Notification" in window && "serviceWorker" in navigator; }
async function avRegistrarSW() {
  if (!avSoportaNotif()) return null;
  try { return await navigator.serviceWorker.register("/sw.js"); } catch(e) { return null; }
}
async function avNotificar(avisos) {
  if (!avSoportaNotif() || Notification.permission !== "granted") return;
  const reg = await navigator.serviceWorker.ready.catch(() => null);
  if (!reg) return;
  const ok = avLsDia(AV_LS_OK), ya = avLsDia(AV_LS_NOTIF);
  // Pocas por día: si llegan muchas juntas, Chrome las marca como posible spam
  let enviadas = Object.keys(ya.ids).length;
  for (const a of avisos) {
    if (enviadas >= AV_MAX_DIA) break;
    if (a.nivel === "info" && !a.id.startsWith("hito_")) continue;
    if (ok.ids[a.id] || ya.ids[a.id]) continue;
    try {
      await reg.showNotification(a.titulo, { body:a.detalle, tag:a.id, icon:avIcono(a.icono), badge:"/badge-96.png", data:{ accion:a.accion } });
      ya.ids[a.id] = 1; enviadas++;
    } catch(e) {}
  }
  gfLsSet(AV_LS_NOTIF, ya);
}

// Push con la app cerrada: el celu se suscribe y el servidor (cron diario) manda los avisos
const AV_PUSH_PATH = "vida_personal/_push/subs/actual";
const AV_VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "";
function avB64ABytes(b64) {
  const s = (b64 + "=".repeat((4 - b64.length % 4) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(s); const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
async function avSuscribirPush() {
  if (!AV_VAPID || !firebaseOk || !avSoportaNotif() || !("PushManager" in window) || Notification.permission !== "granted") return false;
  try {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly:true, applicationServerKey:avB64ABytes(AV_VAPID) });
    const j = sub.toJSON();
    const sn = await getDoc(doc(db, AV_PUSH_PATH));
    const lista = sn.exists() ? (sn.data().items || []) : [];
    if (lista.some(x => x.endpoint === j.endpoint)) return true;
    await setDoc(doc(db, AV_PUSH_PATH), { items:[...lista, { endpoint:j.endpoint, keys:j.keys, ts:Date.now() }].slice(-5) });
    return true;
  } catch(e) { return false; }
}
async function avProbarPush() {
  const ok = await avSuscribirPush();
  if (!ok) return AV_VAPID ? "No se pudo activar en este celu" : "Falta configurar las claves en Vercel";
  try {
    const r = await fetch("/api/push-test", { method:"POST", headers: await vpIaHeaders() });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return d.error || "Error al enviar";
    return d.enviados ? "Enviado. Cerrá la app y debería llegarte" : "No hay celulares suscriptos";
  } catch(e) { return "Sin conexión"; }
}

// Panel de avisos del inicio
function VpAvisosPanel({ onAccion }) {
  const avisos = useAvisos();
  const [ok, setOk] = useState(() => avLsDia(AV_LS_OK));
  const [abierto, setAbierto] = useState(false);
  const [permiso, setPermiso] = useState(() => avSoportaNotif() ? Notification.permission : "no");

  async function activar() {
    await avRegistrarSW();
    try { const p = await Notification.requestPermission(); setPermiso(p); } catch(e) {}
    await avSuscribirPush();
    try { window.dispatchEvent(new CustomEvent("vp-avisos")); } catch(e) {}
  }
  const [prueba, setPrueba] = useState("");
  async function probar() { setPrueba("Enviando…"); setPrueba(await avProbarPush()); }
  function marcar(a) {
    const n = { ...ok, ids:{ ...ok.ids, [a.id]:1 } };
    setOk(n); gfLsSet(AV_LS_OK, n);
    if (a.id.startsWith("hito_")) { const h = gfLsGet(AV_LS_HITOS) || {}; h[a.id.slice(5)] = 1; gfLsSet(AV_LS_HITOS, h); }
  }

  if (!avisos) return null;
  const activos = avisos.filter(a => !ok.ids[a.id]);
  const lista = abierto ? activos : activos.slice(0, 3);
  const colorNivel = n => n === "alta" ? "#C9724C" : n === "media" ? G.gold : G.textSec;

  return (
    <div data-testid="avisos" style={{ border:`1px solid ${activos.some(a => a.nivel === "alta") ? "#8A3A2A" : G.border}`, borderRadius:4,
      background:G.surf, padding:"10px 12px", marginBottom:14 }}>
      <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: activos.length ? 6 : 0 }}>
        <div style={{ fontSize:11, fontWeight:700, letterSpacing:1, fontFamily:"'Courier New',monospace", color:G.textSec }}>
          🔔 AVISOS {activos.length ? `· ${activos.length}` : ""}
        </div>
        {permiso === "default" && (
          <button onClick={activar} style={{ fontSize:10, background:G.goldDim, color:G.gold, border:`1px solid ${G.goldMid}`, borderRadius:3, padding:"4px 8px", cursor:"pointer" }}>
            Activar en el celu
          </button>
        )}
        {permiso === "denied" && <span style={{ fontSize:9, color:G.textDim }}>Notificaciones bloqueadas en el navegador</span>}
        {permiso === "granted" && AV_VAPID && (
          <button onClick={probar} style={{ fontSize:10, background:"none", color:G.textSec, border:`1px solid ${G.border}`, borderRadius:3, padding:"4px 8px", cursor:"pointer" }}>
            Probar aviso
          </button>
        )}
      </div>
      {prueba && <div style={{ fontSize:10, color:G.textSec, marginBottom:6 }}>{prueba}</div>}
      {activos.length === 0 ? (
        <div style={{ fontSize:11, color:"#7AB85A", marginTop:4 }}>✓ Todo al día</div>
      ) : lista.map(a => (
        <div key={a.id} style={{ display:"flex", gap:8, alignItems:"flex-start", padding:"7px 0", borderTop:`1px solid ${G.border}` }}>
          <span style={{ fontSize:16 }}>{a.icono}</span>
          <div onClick={() => onAccion && onAccion(a.accion)} style={{ flex:1, minWidth:0, cursor:"pointer" }}>
            <div style={{ fontSize:12, fontWeight:600, color:colorNivel(a.nivel) }}>{a.titulo}</div>
            <div style={{ fontSize:11, color:G.textSec, marginTop:1, lineHeight:1.4 }}>{a.detalle}</div>
          </div>
          <button onClick={() => marcar(a)} aria-label="Listo" title="Listo por hoy"
            style={{ background:"none", border:`1px solid ${G.border}`, borderRadius:3, color:G.textSec, fontSize:11, padding:"3px 7px", cursor:"pointer" }}>✓</button>
        </div>
      ))}
      {activos.length > 3 && (
        <button onClick={() => setAbierto(x => !x)} style={{ background:"none", border:"none", color:G.textSec, fontSize:11, textDecoration:"underline", cursor:"pointer", marginTop:4 }}>
          {abierto ? "Ver menos" : `Ver los ${activos.length} avisos`}
        </button>
      )}
    </div>
  );
}

// Notifica aunque el panel no esté a la vista (app abierta en otra pantalla)
function VpNotificador() {
  const avisos = useAvisos();
  useEffect(() => { avRegistrarSW().then(() => avSuscribirPush()); }, []);
  useEffect(() => { if (avisos) avNotificar(avisos); }, [avisos]);
  return null;
}

function VpFinanzas({ onBack }) {
  const [tab, setTab] = useState(() => { try { return sessionStorage.getItem("vp_fin_tab") || "mes"; } catch(e) { return "mes"; } }); // mes | meta
  useEffect(() => { try { sessionStorage.setItem("vp_fin_tab", tab); } catch(e) {} }, [tab]);
  const [mid, setMid] = useState(vpMesId());
  const { cargando, datos } = useFinMes(mid);
  const [items, setItems] = useState(null);
  const [estado, setEstado] = useState("idle"); // idle | saving | saved | error
  const esFuturo = mid > vpMesId();

  useEffect(() => { setItems(null); setEstado("idle"); }, [mid]);
  useEffect(() => {
    if (datos && datos.mid === mid && items === null) {
      setItems(datos.ing.items.map(it => ({ ...it, txt: it.monto ? gfFmt(it.monto) : "" })));
    }
  }, [datos, mid]);

  function cambiar(i, campo, val) {
    setItems(arr => arr.map((it, j) => j === i ? { ...it, [campo]: val } : it));
    setEstado("idle");
  }
  async function guardar() {
    setEstado("saving");
    const lista = (items || []).filter(it => (it.nombre || "").trim())
      .map(it => ({ id: it.id, nombre: it.nombre.trim(), monto: gfMonto(it.txt), unico: it.unico }));
    const ok = await finGuardarIngresos(mid, lista);
    setEstado(ok ? "saved" : "error");
    if (ok) setTimeout(() => setEstado("idle"), 1500);
  }

  const totalEditado = (items || []).reduce((a, it) => a + gfMonto(it.txt), 0);

  return (
    <div style={{ minHeight:"100vh", background:G.bg, fontFamily:"system-ui,sans-serif",
      padding:"24px 16px 96px", maxWidth:430, margin:"0 auto" }}>
      <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:16 }}>
        <button onClick={onBack} style={S.btn(false, false)}>← Pilares</button>
      </div>
      <div style={{ textAlign:"center", marginBottom:14 }}>
        <div style={{ fontSize:28, marginBottom:6 }}>💰</div>
        <div style={{ fontSize:14, fontWeight:700, color:G.text, letterSpacing:1, fontFamily:"'Courier New',monospace" }}>
          {tab === "meta" ? "META DEPTO" : "AHORRO DEL MES"}
        </div>
      </div>

      <div style={{ display:"flex", gap:6, marginBottom:14 }}>
        {[["mes", "📊 Mes"], ["meta", "🏠 Meta Depto"]].map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)}
            style={{ flex:1, padding:"10px", borderRadius:4, fontSize:13, cursor:"pointer",
              border:`1px solid ${tab === id ? G.gold : G.border}`, background: tab === id ? G.goldDim : G.surf2,
              color: tab === id ? G.gold : G.textSec, fontWeight: tab === id ? 700 : 400 }}>{label}</button>
        ))}
      </div>

      {tab === "meta" ? <VpMetaDepto/> : <>
      {/* Selector de mes */}
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:12 }}>
        <button onClick={() => setMid(gfMesAnterior(mid))} style={S.btn(false, false)}>‹</button>
        <div style={{ fontSize:14, color:G.gold, fontWeight:700 }}>{gfMesLabel(mid)}</div>
        <button onClick={() => setMid(gfMesSiguiente(mid))} disabled={esFuturo}
          style={{ ...S.btn(false, false), opacity: esFuturo ? .3 : 1 }}>›</button>
      </div>

      {/* Resumen */}
      <div style={{ ...S.card, padding:"14px" }}>
        {cargando || !datos ? (
          <div style={{ fontSize:12, color:G.textSec, textAlign:"center" }}>Cargando…</div>
        ) : (
          <>
            <FinFila label="Ingresos" valor={datos.ingresos} color="#7AB85A"/>
            <FinFila label="Fijos pagados" valor={datos.fijosPagados} signo="−"/>
            <FinFila label="Gastos variables" valor={datos.variables} signo="−"/>
            <FinFila label="Ahorro" valor={Math.abs(datos.ahorro)} signo={datos.ahorro < 0 ? "−" : ""}
              color={finColorAhorro(datos.ahorro)} fuerte/>
            {datos.cargaIngresos && datos.ingresos > 0 && (() => {
              const tasa = datos.ahorro / datos.ingresos * 100;
              const color = tasa >= 50 ? "#7AB85A" : tasa >= 43 ? G.gold : "#C9724C";
              return (
                <div style={{ display:"flex", justifyContent:"space-between", fontSize:12, marginTop:4 }}>
                  <span style={{ color:G.textSec }}>Tasa de ahorro <span style={{ fontSize:10 }}>(meta 50%, piso 43%)</span></span>
                  <span style={{ color, fontWeight:700 }}>{Math.round(tasa)}%</span>
                </div>
              );
            })()}
            {datos.fijosPendientes > 0 && (
              <div style={{ fontSize:11, color:G.textSec, marginTop:6 }}>
                Te faltan pagar ${gfFmt(datos.fijosPendientes)} de fijos. Si los pagás, el ahorro queda en{" "}
                <b style={{ color:finColorAhorro(datos.ahorroProyectado) }}>${gfFmt(datos.ahorroProyectado)}</b>.
              </div>
            )}
            {!datos.cargaIngresos && (
              <div style={{ fontSize:11, color:G.gold, marginTop:6 }}>
                Todavía no guardaste los ingresos de este mes. Cargalos abajo.
              </div>
            )}
          </>
        )}
      </div>

      <FinTopes mid={mid}/>

      {/* Ingresos */}
      <div style={{ ...S.card, padding:"14px" }}>
        <div style={{ fontSize:9, color:G.gold, letterSpacing:2, marginBottom:10 }}>INGRESOS DE {gfMesLabel(mid).toUpperCase()}</div>
        {datos?.ing?.copiado && items && (
          <div style={{ fontSize:11, color:G.textSec, marginBottom:10 }}>
            Copiado de {gfMesLabel(datos.ing.desde)}. Revisá los montos y guardá.
          </div>
        )}
        {(items || []).map((it, i) => (
          <div key={it.id} style={{ display:"flex", gap:6, marginBottom:8, alignItems:"center" }}>
            <input value={it.nombre} onChange={e => cambiar(i, "nombre", e.target.value)} placeholder="Ingreso"
              style={{ ...S.inp(false), flex:3, fontSize:14 }}/>
            <input value={it.txt} onChange={e => cambiar(i, "txt", e.target.value)} inputMode="decimal" placeholder="$ 0"
              style={{ ...S.inp(false), flex:2, fontSize:14, textAlign:"right" }}/>
            <button onClick={() => { setItems(arr => arr.filter((_, j) => j !== i)); setEstado("idle"); }}
              aria-label="Quitar" style={{ background:"none", border:"none", color:G.textSec, fontSize:18, cursor:"pointer" }}>×</button>
          </div>
        ))}
        <button onClick={() => setItems(arr => [...(arr || []), { id: finNuevoId(), nombre:"", txt:"" }])}
          style={{ ...S.btn(false, false), width:"100%", marginBottom:10 }}>+ Agregar ingreso</button>
        <div style={{ display:"flex", justifyContent:"space-between", fontSize:13, color:G.textSec, marginBottom:10 }}>
          <span>Total</span><span style={{ color:G.text, fontWeight:700 }}>${gfFmt(totalEditado)}</span>
        </div>
        <button onClick={guardar} disabled={!items || estado === "saving"}
          style={{ ...S.btn(true, false), width:"100%", padding:"12px" }}>
          {estado === "saving" ? "Guardando…" : estado === "saved" ? "✓ Guardado" : estado === "error" ? "Error, reintentar" : "Guardar ingresos"}
        </button>
      </div>
      </>}
    </div>
  );
}

// Pantalla actual guardada en la pestaña (sessionStorage): al recargar, la app vuelve donde estabas
const VP_NAV_KEY = "vp_nav_v1";
function vpLeerNav() {
  try { return JSON.parse(sessionStorage.getItem(VP_NAV_KEY) || "{}") || {}; } catch(e) { return {}; }
}

function VpApp() {
  const [ini] = useState(vpLeerNav);
  const [pilarInicial, setPilarInicial] = useState(ini.pilarInicial ?? null);
  const [mostrarCompras, setMostrarCompras] = useState(!!ini.mostrarCompras);
  const [mostrarLogros, setMostrarLogros]   = useState(!!ini.mostrarLogros);
  const [mostrarPlan, setMostrarPlan]       = useState(!!ini.mostrarPlan);
  const [mostrarFijos, setMostrarFijos]     = useState(!!ini.mostrarFijos);
  const [mostrarFinanzas, setMostrarFinanzas] = useState(!!ini.mostrarFinanzas);
  const [fijosDesde, setFijosDesde]         = useState(ini.fijosDesde || "selector");
  const [mostrarStock, setMostrarStock]     = useState(!!ini.mostrarStock);
  const [mostrarCocina, setMostrarCocina]   = useState(!!ini.mostrarCocina);
  const [mostrarPreparar, setMostrarPreparar] = useState(!!ini.mostrarPreparar);
  const [prepararDesde, setPrepararDesde]   = useState(ini.prepararDesde || "selector");
  const [stockDesdePreparar, setStockDesdePreparar] = useState(false);
  const [tablaDesdePreparar, setTablaDesdePreparar] = useState(false);
  const [mostrarRecetas, setMostrarRecetas] = useState(!!ini.mostrarRecetas);
  const [mostrarTablaNutricional, setMostrarTablaNutricional] = useState(!!ini.mostrarTablaNutricional);
  const [mostrarCalculadoraObjetivo, setMostrarCalculadoraObjetivo] = useState(!!ini.mostrarCalculadoraObjetivo);
  const [mostrarHistorialFitness, setMostrarHistorialFitness] = useState(!!ini.mostrarHistorialFitness);
  const [recetaParaCocinar, setRecetaParaCocinar] = useState(ini.recetaParaCocinar ?? null);
  const [selectedMonth, setSelectedMonth] = useState(() => ALL_MONTHS.find(m => m.id === ini.selectedMonthId) || null);
  const [nav, setNav]     = useState(ini.nav || "month"); // month | week | day
  const [wIdx, setWIdx]   = useState(ini.wIdx || 0);
  const [dIdx, setDIdx]   = useState(ini.dIdx || 0);

  useEffect(() => {
    try {
      sessionStorage.setItem(VP_NAV_KEY, JSON.stringify({
        pilarInicial, mostrarCompras, mostrarLogros, mostrarPlan, mostrarFijos, mostrarFinanzas, fijosDesde,
        mostrarStock, mostrarCocina, mostrarPreparar, prepararDesde, mostrarRecetas, mostrarTablaNutricional, mostrarCalculadoraObjetivo,
        mostrarHistorialFitness, recetaParaCocinar, selectedMonthId: selectedMonth?.id || null, nav, wIdx, dIdx,
      }));
    } catch(e) {}
  }, [pilarInicial, mostrarCompras, mostrarLogros, mostrarPlan, mostrarFijos, mostrarFinanzas, fijosDesde,
      mostrarStock, mostrarCocina, mostrarPreparar, prepararDesde, mostrarRecetas, mostrarTablaNutricional, mostrarCalculadoraObjetivo,
      mostrarHistorialFitness, recetaParaCocinar, selectedMonth, nav, wIdx, dIdx]);

  function irAHoy(pilarId) {
    const { mesId, wIdx: wHoy, dIdx: dHoy } = hoyVp();
    const mes = ALL_MONTHS.find(m => m.id === mesId);
    setPilarInicial(pilarId);
    setSelectedMonth(mes || null);
    setWIdx(wHoy);
    setDIdx(dHoy);
    setNav("day");
  }

  // Winter Arc · Plan 100 días — fases, objetivos, hidratación, balanza crudo→cocido, logros y reinicio
  if (mostrarPlan) {
    return <VpPlan
      onBack={() => setMostrarPlan(false)}
      onAbrirCocina={() => { setMostrarPlan(false); setMostrarCocina(true); }}
      onAbrirPreparar={() => { setPrepararDesde("plan"); setMostrarPlan(false); setMostrarPreparar(true); }}
      onAbrirCompras={() => { setMostrarPlan(false); setMostrarCompras(true); }}
      onAbrirTabla={() => { setMostrarPlan(false); setMostrarTablaNutricional(true); }}
      onAbrirCalculadora={() => { setMostrarPlan(false); setMostrarCalculadoraObjetivo(true); }}
    />;
  }

  // Finanzas — ingresos y ahorro del mes
  if (mostrarFinanzas) {
    return <VpFinanzas onBack={() => setMostrarFinanzas(false)} />;
  }

  // Gastos fijos del hogar — plantilla única + monto/pago mensual; alimenta los gastos de Compras
  if (mostrarFijos) {
    return <VpGastosFijos onBack={() => { setMostrarFijos(false); if (fijosDesde==="compras") setMostrarCompras(true); }} />;
  }

  // Lista de compras — pantalla independiente, transversal a los pilares
  if (mostrarCompras) {
    return <VpListaCompras
      onBack={() => setMostrarCompras(false)}
      onAbrirFijos={() => { setFijosDesde("compras"); setMostrarCompras(false); setMostrarFijos(true); }}
      onAbrirStock={() => { setMostrarCompras(false); setMostrarStock(true); }}
    />;
  }

  // Preparar tuppers — compra → cocción → gramos cocidos por tupper → guardar
  if (mostrarPreparar) {
    const volver = () => { setMostrarPreparar(false); if (prepararDesde==="plan") setMostrarPlan(true); };
    return <VpPrepararTuppers
      onBack={volver}
      onAbrirStock={() => { setMostrarPreparar(false); setStockDesdePreparar(true); setMostrarStock(true); }}
      onAbrirTabla={() => { setMostrarPreparar(false); setTablaDesdePreparar(true); setMostrarTablaNutricional(true); }}
    />;
  }

  // Stock de alimentos — pantalla independiente
  if (mostrarStock) {
    return <VpStock onBack={() => { setMostrarStock(false); if (stockDesdePreparar) { setStockDesdePreparar(false); setMostrarPreparar(true); } }} />;
  }

  // Tabla nutricional — gestión completa, fuente de datos para Recetas
  if (mostrarTablaNutricional) {
    return <VpTablaNutricional onBack={() => { setMostrarTablaNutricional(false); if (tablaDesdePreparar) { setTablaDesdePreparar(false); setMostrarPreparar(true); } }} />;
  }

  // Calculadora de objetivo fijo — crudo total → tuppers variable
  if (mostrarCalculadoraObjetivo) {
    return <VpCalculadoraObjetivo onBack={() => setMostrarCalculadoraObjetivo(false)} />;
  }

  // Historial de Fitness — sesiones WearJoy + marcas de ejercicios + cardio
  if (mostrarHistorialFitness) {
    return <VpHistorialFitness onBack={() => setMostrarHistorialFitness(false)} />;
  }

  // Recetas — pantalla independiente, conecta hacia Cocina al elegir "cocinar esta receta"
  if (mostrarRecetas) {
    return <VpRecetasScreen
      onBack={() => setMostrarRecetas(false)}
      onUsarReceta={(r) => { setRecetaParaCocinar(r); setMostrarRecetas(false); setMostrarCocina(true); }}
    />;
  }

  // Cocina — calculador de porciones + verificación de stock
  if (mostrarCocina) {
    return <VpCocina
      onBack={() => { setMostrarCocina(false); setRecetaParaCocinar(null); }}
      onVerRecetas={() => { setMostrarCocina(false); setMostrarRecetas(true); }}
      recetaSeleccionada={recetaParaCocinar}
      onLimpiarSeleccion={() => setRecetaParaCocinar(null)}
    />;
  }

  // Trofeos / logros — pantalla independiente, transversal a los pilares
  if (mostrarLogros) {
    return <VpLogrosScreen onBack={() => setMostrarLogros(false)} />;
  }

  // Mostrar selector si no hay pilar elegido
  if (!pilarInicial) {
    return (
      <VpSelector
        onSelect={p => setPilarInicial(p)}
        onSelectHoy={() => irAHoy("fe")}
        onSelectCompras={() => setMostrarCompras(true)}
        onSelectLogros={() => setMostrarLogros(true)}
        onSelectPlan={() => setMostrarPlan(true)}
        onSelectPreparar={() => { setPrepararDesde("selector"); setMostrarPreparar(true); }}
        onSelectFijos={() => { setFijosDesde("selector"); setMostrarFijos(true); }}
        onSelectFinanzas={() => setMostrarFinanzas(true)}
        onAccionAviso={accion => {
          if (accion === "gasto") { try { window.dispatchEvent(new CustomEvent("vp-abrir-gasto")); } catch(e) {} return; }
          if (accion === "fijos") { setFijosDesde("selector"); setMostrarFijos(true); return; }
          try { sessionStorage.setItem("vp_fin_tab", accion === "meta" ? "meta" : "mes"); } catch(e) {}
          setMostrarFinanzas(true);
        }}
      />
    );
  }

  const pilarActual = VP_PILARES.find(p => p.id === pilarInicial);

  return (
    <div style={{fontFamily:"system-ui,sans-serif",maxWidth:430,margin:"0 auto",
      color:G.text,paddingBottom:40,minHeight:"100vh",background:G.bg}}>

      {/* HEADER */}
      <div style={{padding:"1rem 1rem .75rem",borderBottom:`1px solid ${G.border}`,
        background:G.surf,marginBottom:8}}>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:10}}>
          <div>
            <div style={{fontSize:13,fontWeight:600,color:G.gold,letterSpacing:1,fontFamily:"'Courier New',monospace"}}>
              🃏 UN NUEVO COMIENZO
            </div>
            <div style={{fontSize:11,color:G.textSec,marginTop:2}}>
              {pilarActual && `${pilarActual.color.emoji} ${pilarActual.label}`}
            </div>
          </div>
          <button onClick={()=>setPilarInicial(null)} style={S.btnSm(false)}>
            ☰ Pilares
          </button>
        </div>

        {/* Firebase status */}
        <div style={{fontSize:10,padding:"3px 8px",borderRadius:3,display:"inline-flex",
          alignItems:"center",gap:5,marginBottom:10,letterSpacing:.5,
          background:firebaseOk?G.okBg:G.goldDim,
          color:firebaseOk?"#7AB85A":G.gold,
          border:`1px solid ${firebaseOk?"#5C8A4A55":G.goldMid}`}}>
          <span style={{width:5,height:5,borderRadius:"50%",display:"inline-block",
            background:firebaseOk?"#7AB85A":G.gold}}/>
          {firebaseOk?"FIREBASE CONECTADO":"MODO LOCAL"}
        </div>

        {/* Selector de mes */}
        <select value={selectedMonth?.id||""} onChange={e=>{
          const m=ALL_MONTHS.find(x=>x.id===e.target.value);
          setSelectedMonth(m||null); setNav("month");
        }} style={{...S.inp(false),marginBottom:8,cursor:"pointer"}}>
          <option value="">— Seleccionar mes —</option>
          {ALL_MONTHS.filter(m=>m.year===2026).map(m=>(
            <option key={m.id} value={m.id}>{m.label}</option>
          ))}
        </select>

        {/* Breadcrumb */}
        {selectedMonth&&(
          <div style={{display:"flex",gap:4,fontSize:12,alignItems:"center",flexWrap:"wrap"}}>
            <button onClick={()=>setNav("month")} style={S.btnSm(nav==="month")}>
              {selectedMonth.label}
            </button>
            {(nav==="week"||nav==="day")&&<>
              <span style={{color:G.textDim}}>›</span>
              <button onClick={()=>setNav("week")} style={S.btnSm(nav==="week")}>
                Sem. {wIdx+1}
              </button>
            </>}
            {nav==="day"&&<>
              <span style={{color:G.textDim}}>›</span>
              <button style={S.btnSm(true)}>
                {DIAS[dIdx].substring(0,3)}
              </button>
            </>}
          </div>
        )}
      </div>

      {/* Contenido */}
      <div style={{padding:"0 1rem"}}>
        {!selectedMonth ? (
          <div style={{textAlign:"center",padding:"48px 20px",color:G.textDim}}>
            <div style={{fontSize:28,marginBottom:12,opacity:.6}}>📅</div>
            <div style={{fontSize:13,marginBottom:4,color:G.textSec,fontFamily:"system-ui,sans-serif"}}>Seleccioná un mes para comenzar</div>
            <div style={{fontSize:11,letterSpacing:1}}>2026 DISPONIBLE · 12 MESES</div>
          </div>
        ) : nav==="month" ? (
          <VpMonthView
            mesId={selectedMonth.id}
            mesLabel={selectedMonth.label}
            onWeekSelect={i=>{ setWIdx(i); setNav("week"); }}
          />
        ) : nav==="week" ? (
          <VpWeekView
            mesId={selectedMonth.id}
            wIdx={wIdx}
            pilarInicial={pilarInicial}
            onDaySelect={i=>{ setDIdx(i); setNav("day"); }}
            onBack={()=>setNav("month")}
          />
        ) : (
          <VpDayView
            mesId={selectedMonth.id}
            wIdx={wIdx}
            dIdx={dIdx}
            pilarInicial={pilarInicial}
            onBack={()=>setNav("week")}
            onAbrirCocina={()=>setMostrarCocina(true)}
            onAbrirPreparar={()=>{ setPrepararDesde("dia"); setMostrarPreparar(true); }}
            onAbrirStock={()=>setMostrarStock(true)}
            onAbrirTablaNutricional={()=>setMostrarTablaNutricional(true)}
            onAbrirCalculadoraObjetivo={()=>setMostrarCalculadoraObjetivo(true)}
            onAbrirHistorialFitness={()=>setMostrarHistorialFitness(true)}
          />
        )}
      </div>
    </div>
  );
}


// ═══════════════════════════════════════════════════════════════════════════════
// APP ROOT — Jarvis Wake Up → Un Nuevo Comienzo
// ═══════════════════════════════════════════════════════════════════════════════
// ═══════════════════════════════════════════════════════════════════════════
// "+ GASTO" — botón flotante para cargar un gasto suelto en 2 toques.
// Guarda en el mismo historial que las compras (semana/mes), así suma en
// totales y rankings por categoría.
// ═══════════════════════════════════════════════════════════════════════════
const GR_CATEGORIAS = [
  { sector:"supermercado",  label:"Súper" },
  { sector:"comida_afuera", label:"Comida afuera" },
  { sector:"auto",          label:"Auto/Nafta" },
  { sector:"salud",         label:"Salud" },
  { sector:"salidas",       label:"Salidas" },
  { sector:"otros",         label:"Varios" },
  { sector:"imprevistos",   label:"Imprevistos" },
  { sector:"casa_ituzaingo", label:"Casa Ituzaingó" },
];
function grHoyISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
}
// Fecha elegida (YYYY-MM-DD) → timestamp. Si es hoy, usa la hora actual; si no, el mediodía.
function grTsDeFecha(iso) {
  if (iso === grHoyISO()) return Date.now();
  const [a, m, d] = iso.split("-").map(Number);
  return new Date(a, m - 1, d, 12, 0, 0).getTime();
}

function VpGastoRapido() {
  const [abierto, setAbierto] = useState(false);
  const [monto, setMonto]     = useState("");
  const [sector, setSector]   = useState("supermercado");
  const [nota, setNota]       = useState("");
  const [fecha, setFecha]     = useState(grHoyISO);
  const [guardando, setGuardando] = useState(false);
  const [err, setErr]         = useState("");
  const [aviso, setAviso]     = useState("");

  function abrir() {
    setMonto(""); setNota(""); setErr(""); setFecha(grHoyISO()); setAbierto(true);
  }
  useEffect(() => {
    window.addEventListener("vp-abrir-gasto", abrir);
    return () => window.removeEventListener("vp-abrir-gasto", abrir);
  }, []);
  async function guardar() {
    const m = gfMonto(monto);
    if (!m) { setErr("Poné un monto"); return; }
    if (!fecha || fecha > grHoyISO()) { setErr("La fecha no puede ser futura"); return; }
    const cat = GR_CATEGORIAS.find(c => c.sector === sector);
    setGuardando(true); setErr("");
    try {
      const r = await vpArchivarGasto({ texto: nota.trim() || cat.label, monto: m, sector }, grTsDeFecha(fecha));
      if (!r) throw new Error("sin conexión");
      setAbierto(false);
      setAviso(`✓ $${gfFmt(m)} en ${cat.label}`);
      setTimeout(() => setAviso(""), 2500);
    } catch(e) {
      setErr("No se pudo guardar. Revisá la conexión");
    }
    setGuardando(false);
  }

  return (
    <>
      {aviso && (
        <div style={{position:"fixed",left:"50%",bottom:92,transform:"translateX(-50%)",zIndex:60,
          background:G.okBg,border:`1px solid ${G.ok}`,color:"#B5D99C",fontSize:13,padding:"8px 14px",
          borderRadius:4,fontFamily:"system-ui,sans-serif",whiteSpace:"nowrap"}}>{aviso}</div>
      )}
      {!abierto && (
        <button onClick={abrir} aria-label="Cargar gasto"
          style={{position:"fixed",right:16,bottom:"calc(20px + env(safe-area-inset-bottom))",zIndex:50,
            background:G.gold,color:"#000",border:"none",borderRadius:28,padding:"14px 18px",
            fontSize:15,fontWeight:700,boxShadow:"0 4px 18px #000a",cursor:"pointer",
            fontFamily:"system-ui,sans-serif",touchAction:"manipulation"}}>
          + Gasto
        </button>
      )}
      {abierto && (
        <div onClick={() => !guardando && setAbierto(false)}
          style={{position:"fixed",inset:0,background:"#000b",zIndex:70,display:"flex",alignItems:"flex-end",justifyContent:"center"}}>
          <div onClick={e => e.stopPropagation()}
            style={{width:"100%",maxWidth:430,background:G.surf,borderTop:`1px solid ${G.gold}66`,
              borderRadius:"12px 12px 0 0",padding:"18px 16px calc(18px + env(safe-area-inset-bottom))",
              fontFamily:"system-ui,sans-serif",boxSizing:"border-box"}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
              <div style={{fontSize:10,color:G.gold,letterSpacing:3}}>NUEVO GASTO</div>
              <button onClick={() => setAbierto(false)}
                style={{background:"none",border:"none",color:G.textSec,fontSize:20,cursor:"pointer"}}>×</button>
            </div>
            <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:12}}>
              <span style={{fontSize:26,color:G.textSec}}>$</span>
              <input autoFocus inputMode="decimal" placeholder="0" value={monto}
                onChange={e => setMonto(e.target.value)} onKeyDown={e => e.key==="Enter" && guardar()}
                style={{...S.inp(!!err && !gfMonto(monto)),flex:1,fontSize:28,padding:"8px 10px",fontWeight:600}}/>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:6,marginBottom:12}}>
              {GR_CATEGORIAS.map(c => {
                const info = VP_SECTORES_COMPRA.find(s => s.id === c.sector) || {};
                const act = sector === c.sector;
                return (
                  <button key={c.sector} onClick={() => setSector(c.sector)}
                    style={{padding:"10px 4px",borderRadius:6,fontSize:12,cursor:"pointer",
                      border:`1px solid ${act ? info.color : G.border}`,
                      background:act ? `${info.color}22` : G.surf2,
                      color:act ? info.color : G.textSec,fontWeight:act ? 600 : 400}}>
                    <div style={{fontSize:18}}>{info.emoji}</div>{c.label}
                  </button>
                );
              })}
            </div>
            <div style={{display:"flex",gap:6,marginBottom:12}}>
              <input placeholder="Detalle (opcional)" value={nota} onChange={e => setNota(e.target.value)}
                style={{...S.inp(false),flex:2,fontSize:16}}/>
              <input type="date" value={fecha} max={grHoyISO()} onChange={e => setFecha(e.target.value)}
                style={{...S.inp(false),flex:1,fontSize:14,colorScheme:"dark"}}/>
            </div>
            <button onClick={guardar} disabled={guardando}
              style={{width:"100%",padding:"14px",background:G.gold,border:"none",borderRadius:4,color:"#000",
                fontSize:15,fontWeight:700,cursor:"pointer",opacity:guardando ? .6 : 1}}>
              {guardando ? "Guardando…" : "Guardar gasto"}
            </button>
            {err && <div style={{fontSize:12,color:"#C9724C",marginTop:10,textAlign:"center"}}>{err}</div>}
          </div>
        </div>
      )}
    </>
  );
}

// ═══════════════════════════════════════════════════════════════════════════
// ACCESO — login con Firebase Auth (email + contraseña). Sin sesión no se
// muestra nada ni se leen datos: las reglas de Firestore exigen el usuario.
// La sesión queda guardada en el dispositivo, así que se entra una sola vez.
// ═══════════════════════════════════════════════════════════════════════════
function vpErrorLogin(code) {
  if (["auth/invalid-credential","auth/wrong-password","auth/user-not-found","auth/invalid-email"].includes(code))
    return "Email o contraseña incorrectos";
  if (code === "auth/too-many-requests") return "Demasiados intentos. Probá en unos minutos";
  if (code === "auth/network-request-failed") return "Sin conexión. Revisá internet";
  return "No se pudo entrar. Probá de nuevo";
}

const ACC_LS_EMAIL = "vp_ultimo_email";

function AccesoScreen() {
  // Recuerda el último email usado en este dispositivo
  const [email, setEmail] = useState(() => { try { return localStorage.getItem(ACC_LS_EMAIL) || ""; } catch(e) { return ""; } });
  const [pass, setPass]   = useState("");
  const [err, setErr]     = useState("");
  const [enviando, setEnviando] = useState(false);

  // Si el navegador tiene la contraseña guardada (Google Password Manager), la propone
  useEffect(() => {
    try {
      if (!window.PasswordCredential || !navigator.credentials) return;
      navigator.credentials.get({ password:true, mediation:"optional" }).then(c => {
        if (c && c.type === "password") { setEmail(c.id); if (c.password) setPass(c.password); }
      }).catch(() => {});
    } catch(e) {}
  }, []);

  async function entrar(e) {
    e?.preventDefault?.();
    if (!email.trim() || !pass) { setErr("Completá email y contraseña"); return; }
    setEnviando(true); setErr("");
    try {
      await signInWithEmailAndPassword(auth, email.trim(), pass);
      try { localStorage.setItem(ACC_LS_EMAIL, email.trim()); } catch(e) {}
      // Ofrece guardar la contraseña en el gestor del navegador (Chrome/Android)
      try {
        if (window.PasswordCredential && navigator.credentials) {
          await navigator.credentials.store(new window.PasswordCredential({ id:email.trim(), password:pass, name:email.trim() }));
        }
      } catch(e) {}
    }
    catch (e) { setErr(vpErrorLogin(e?.code)); }
    setEnviando(false);
  }

  return (
    <div style={{minHeight:"100vh",background:"#000",display:"flex",alignItems:"center",justifyContent:"center",
      padding:"24px 16px",fontFamily:"system-ui,sans-serif"}}>
      <form onSubmit={entrar} method="post" action="#" autoComplete="on" style={{width:"100%",maxWidth:340}}>
        <div style={{fontSize:10,color:G.gold,letterSpacing:4,textAlign:"center",marginBottom:6}}>ACCESO PRIVADO</div>
        <div style={{fontSize:13,color:G.textSec,textAlign:"center",marginBottom:24}}>Entrá con tu cuenta para ver tus datos</div>
        <input type="email" name="email" id="email" autoComplete="username" inputMode="email" placeholder="Email"
          value={email} onChange={e=>setEmail(e.target.value)}
          style={{...S.inp(false),width:"100%",boxSizing:"border-box",fontSize:16,padding:"12px",marginBottom:10}}/>
        <input type="password" name="password" id="password" autoComplete="current-password" placeholder="Contraseña" autoFocus={!!email}
          value={pass} onChange={e=>setPass(e.target.value)}
          style={{...S.inp(false),width:"100%",boxSizing:"border-box",fontSize:16,padding:"12px",marginBottom:14}}/>
        <button type="submit" disabled={enviando}
          style={{width:"100%",padding:"14px",background:G.gold,border:"none",borderRadius:3,color:"#000",
            fontSize:14,fontWeight:700,letterSpacing:3,cursor:"pointer",opacity:enviando?.6:1}}>
          {enviando ? "ENTRANDO…" : "ENTRAR"}
        </button>
        {err && <div style={{fontSize:12,color:"#C9724C",marginTop:12,textAlign:"center"}}>{err}</div>}
      </form>
    </div>
  );
}

export default function App(){
  const [usuario, setUsuario] = useState(undefined); // undefined = verificando sesión
  // La intro (Jarvis + versículo) se muestra una sola vez por día
  const [activo,setActivo]=useState(() => {
    try { return localStorage.getItem("vp_intro_visto") === grHoyISO(); } catch(e) { return false; }
  });
  function terminarIntro() {
    try { localStorage.setItem("vp_intro_visto", grHoyISO()); } catch(e) {}
    setActivo(true);
  }

  useEffect(() => {
    if (!auth) { setUsuario(null); return; }
    return onAuthStateChanged(auth, u => setUsuario(u || null));
  }, []);

  if (usuario === undefined) return <div style={{minHeight:"100vh",background:"#000"}}/>;
  if (!usuario) return <AccesoScreen/>;

  if(!activo) return <LoginScreen onLogin={terminarIntro}/>;

  return (
    <>
      <VpApp />
      <VpGastoRapido />
      <VpNotificador />
    </>
  );
}
