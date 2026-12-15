import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig, loadEnv } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { vercelApiDev } from './scripts/vite-vercel-api.ts'

/**
 * PWA: instalável, com aviso de versão nova a cada build e a interface abrindo offline.
 * Dados (Supabase e /api) nunca passam pelo cache do service worker: sem dado velho nem de outra conta.
 * O service worker é nosso (src/sw/sw.ts) por causa das notificações push.
 */
const pwa = VitePWA({
  strategies: 'injectManifest',
  srcDir: 'src/sw',
  filename: 'sw.ts', // sai como /sw.js
  registerType: 'prompt', // nunca recarrega sozinho: o app mostra "Nova versão disponível"
  injectRegister: false, // registrado em src/main.ts (usePwaUpdate)
  manifest: {
    id: '/',
    name: 'AbyssRaider',
    short_name: 'AbyssRaider',
    description: 'Organize raids de Aion 2: vincule seu personagem, monte parties e marque a agenda.',
    lang: 'pt-BR',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    theme_color: '#020713',
    background_color: '#020713',
    categories: ['games', 'social'],
    // Abrir pelo ícone ou por um link com o app aberto reaproveita a janela (Chrome/Edge).
    launch_handler: { client_mode: ['navigate-existing', 'auto'] },
    // Toque longo no ícone (Android, computador).
    shortcuts: [
      { name: 'Agenda', url: '/agenda', icons: [{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' }] },
      { name: 'Parties', url: '/parties', icons: [{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' }] },
      { name: 'Patch notes', url: '/patch-notes', icons: [{ src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' }] },
    ],
    icons: [
      { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
      { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
      { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    screenshots: [
      { src: 'screenshots/narrow.jpg', sizes: '390x844', type: 'image/jpeg', form_factor: 'narrow', label: 'AbyssRaider no celular' },
      { src: 'screenshots/wide.jpg', sizes: '1280x720', type: 'image/jpeg', form_factor: 'wide', label: 'AbyssRaider no computador' },
    ],
  },
  // Rotas offline, fontes e push ficam em src/sw/sw.ts.
  injectManifest: {
    globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,webp,woff2}'],
    // PDF das arcanas (jsPDF, html2canvas, e canvg/DOMPurify que o jsPDF traz): só baixa ao exportar,
    // não na instalação; exportar já precisa de internet para as imagens do jogo.
    globIgnores: [
      'screenshots/**',
      'pwa-source.png',
      'assets/jspdf*',
      'assets/html2canvas*',
      'assets/purify.es-*',
      'assets/index.es-*',
    ],
  },
  // Para testar o service worker com `npm run dev`, troque para true. O teste final é sempre build + preview.
  devOptions: { enabled: false },
})

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // A integração Supabase da Vercel cria NEXT_PUBLIC_SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY.
  // Usamos esses nomes como fallback para não precisar duplicar variáveis na Vercel.
  // Só valores PÚBLICOS entram aqui — nunca exponha secret/service_role no front.
  const env = loadEnv(mode, process.cwd(), '')
  const supabaseUrl = env.VITE_SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || ''
  const supabaseKey = env.VITE_SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_PUBLISHABLE_KEY || ''

  // Imagens do jogo pelo endereço do app (PDF das arcanas): o mesmo rewrite do vercel.json.
  const gameIcons = {
    '/game-icons': {
      target: 'https://assets.playnccdn.com',
      changeOrigin: true,
      rewrite: (path: string) => path.replace(/^\/game-icons/, '/static-aion2-gamedata'),
    },
  }

  return {
    plugins: [vue(), tailwindcss(), vercelApiDev(), pwa],
    server: { proxy: gameIcons },
    preview: { proxy: gameIcons },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(supabaseUrl),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(supabaseKey),
    },
  }
})
