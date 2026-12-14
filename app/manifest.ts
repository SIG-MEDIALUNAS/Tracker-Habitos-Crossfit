import type { MetadataRoute } from 'next'

// Permite instalar la app en el celu ("Agregar a la pantalla principal")
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Tapas 2 · Mi plan',
    short_name: 'Mi plan',
    description: 'Hábitos, gastos y ahorro para el depto',
    start_url: '/',
    display: 'standalone',
    background_color: '#0a0a0a',
    theme_color: '#0a0a0a',
    lang: 'es-AR',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
