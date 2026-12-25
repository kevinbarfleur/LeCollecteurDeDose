import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

// The dictionary of every text of the site: one file per namespace, i18n/locales/fr/<namespace>.json
// holds the keys `<namespace>.*` (docs/TEXTES.md). The list is read when the server starts: a new
// file needs a fresh start of the development server (an in-process restart of Nuxt breaks
// @nuxtjs/i18n, which then loses every message).
const wordingDir = fileURLToPath(new URL('./i18n/locales/fr/', import.meta.url))
const wordingFiles = () => readdirSync(wordingDir).filter(name => name.endsWith('.json')).sort().map(name => `fr/${name}`)

// The production build of the end-to-end tests (tools/e2e/serve.mjs, docs/TESTS.md). Never deployed.
const e2eBuild = process.env.COLLECTEUR_E2E_BUILD === '1'

const refontePreview = process.env.VERCEL_ENV === 'preview' &&
  process.env.VERCEL_GIT_COMMIT_REF === 'codex/reprise-refonte'
const cardSets = refontePreview || process.env.NUXT_PUBLIC_CARD_SETS === 'true'
const prelaunch = process.env.NUXT_PUBLIC_PRELAUNCH === 'true' ||
  (process.env.NUXT_PUBLIC_PRELAUNCH !== 'false' && process.env.NODE_ENV === 'production')
const seasonLogin = Boolean(
  (!refontePreview || process.env.NUXT_PUBLIC_SETS_TWITCH_LOGIN === 'true') &&
  process.env.NUXT_OAUTH_TWITCH_CLIENT_ID &&
  process.env.NUXT_OAUTH_TWITCH_REDIRECT_URL &&
  process.env.DATABASE_URL &&
  (process.env.NUXT_SESSION_PASSWORD?.length ?? 0) >= 32,
)

export default defineNuxtConfig({
  routeRules: {
    '/catalog/art/**': { headers: { 'cache-control': 'public, max-age=31536000, immutable' } },
    // Altar sessions used to live under a French path: old links shared in chat keep working.
    '/rituel/**': { redirect: { to: '/altar/**', statusCode: 301 } },
    // The event of the moment, short enough to be said out loud
    '/merry-vaalmas': { redirect: { to: '/event/merry-vaalmas', statusCode: 302 } },
  },
  compatibilityDate: '2025-05-15',
  // The build of the end-to-end tests (tools/e2e/serve.mjs): a production build in folders of its
  // own, so that it never touches the development server's.
  ...(e2eBuild ? { buildDir: '.nuxt-e2e' } : {}),
  // The build of the tests also writes the client's source maps, unreferenced by the pages ('hidden'):
  // tools/perf/trace.mjs reads them to name the functions a Chrome trace finds costly, in the sources.
  ...(e2eBuild ? { sourcemap: { client: 'hidden' as const } } : {}),
  // i18n/format.js is plain JavaScript shared with the Twitch bot: the server bundles it like its
  // own code instead of leaving it outside (where its path would not resolve).
  nitro: {
    vercel: {
      // Beside the database (Supabase, Frankfurt): run from Virginia, Vercel's default, each query
      // crossed the Atlantic and back.
      functions: { regions: ['fra1'] },
      // The Free plan of Supabase pauses a project without enough queries for a week: a few reads each
      // day (server/api/sets/awake.get.ts). Once a day is the most the Hobby plan of Vercel allows.
      config: { version: 3, crons: [{ path: '/api/sets/awake', schedule: '17 4 * * *' }] },
    },
    externals: { inline: [fileURLToPath(new URL('./i18n/', import.meta.url))] },
    // `import.meta.e2e` is true only in the build of the tests: the sign-in of the test accounts
    // exists there (server/routes/auth/dev.get.ts); in any other build, the code is removed.
    replace: { 'import.meta.e2e': JSON.stringify(e2eBuild) },
    ...(e2eBuild ? { output: { dir: '.output-e2e' } } : {}),
  },
  vite: {
    ...(e2eBuild ? { cacheDir: 'node_modules/.cache/vite-e2e' } : {}),
    define: { 'import.meta.e2e': JSON.stringify(e2eBuild) },
    server: { hmr: { host: '127.0.0.1' } },
    // Nuxt disables HMR for SSR; Vite 7 otherwise still opens its own WebSocket listener.
    $server: { server: { ws: false } },
    // Bundled when the development server starts: discovered later, on the first visit to the
    // Altar or the Labyrinth, they made Vite reload the whole page in the middle of a visit.
    optimizeDeps: {
      include: [
        'three',
        'three/examples/jsm/environments/RoomEnvironment.js',
        'three/examples/jsm/postprocessing/EffectComposer.js',
        'three/examples/jsm/postprocessing/RenderPass.js',
        'three/examples/jsm/postprocessing/UnrealBloomPass.js',
        'three/examples/jsm/postprocessing/OutputPass.js',
        'three/examples/jsm/loaders/GLTFLoader.js',
        'three/examples/jsm/loaders/SVGLoader.js',
        'three/examples/jsm/utils/BufferGeometryUtils.js',
        'three/examples/jsm/lines/Line2.js',
        'three/examples/jsm/lines/LineGeometry.js',
        'three/examples/jsm/lines/LineMaterial.js',
        'gsap',
        'matter-js',
        'html2canvas',
        '@formkit/auto-animate',
        '@tanstack/vue-virtual',
      ],
    },
  },
  // Nuxt DevTools add about a second to every request of the development server on this machine
  // (measured on 8 December 2026: 1.3 s against 0.15 s): off unless asked, NUXT_DEVTOOLS=1.
  devtools: { enabled: process.env.NUXT_DEVTOOLS === '1' },
  
  modules: [
    '@pinia/nuxt',
    '@nuxtjs/tailwindcss',
    '@vueuse/nuxt',
    '@vueuse/motion/nuxt',
    'nuxt-auth-utils',
    '@nuxtjs/i18n',
    ...(cardSets ? [] : ['@nuxtjs/supabase']),
  ],

  supabase: {
    url: process.env.SUPABASE_URL || '',
    key: process.env.SUPABASE_KEY || '',
    redirectOptions: {
      login: '/',
      callback: '/',
      exclude: ['/*'],
    },
    // Use our custom database types file
    types: '~/types/database.ts',
  },

  i18n: {
    locales: [{ code: 'fr', name: 'Français', files: wordingFiles() }],
    defaultLocale: 'fr',
    langDir: 'locales',
    strategy: 'no_prefix',
    lazy: false,
    detectBrowserLanguage: false,
  },

  runtimeConfig: {
    refontePreview,
    oauth: {
      twitch: {
        clientId: process.env.NUXT_OAUTH_TWITCH_CLIENT_ID || '',
        clientSecret: process.env.NUXT_OAUTH_TWITCH_CLIENT_SECRET || '',
        redirectURL: process.env.NUXT_OAUTH_TWITCH_REDIRECT_URL || '',
      }
    },
    session: {
      maxAge: 60 * 60 * 24 * 7
    },
    // Supabase configuration (server-side only)
    supabaseUrl: process.env.SUPABASE_URL || '',
    supabaseKey: process.env.SUPABASE_KEY || '',
    supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
    // Public runtime config (accessible client-side)
    public: {
      cardSets,
      prelaunch: cardSets && prelaunch,
      setsTwitchLogin: cardSets && seasonLogin,
      setsLiveAltar: process.env.NUXT_PUBLIC_SETS_LIVE_ALTAR === 'true',
      supabase: {
        url: process.env.SUPABASE_URL || '',
        key: process.env.SUPABASE_KEY || '',
      },
      // Bot webhook URL for manual trigger execution
      // Can be overridden via BOT_WEBHOOK_URL environment variable
      botWebhookUrl: process.env.BOT_WEBHOOK_URL,
    }
  },

  app: {
    head: {
      // dessin des cartes « Pleine illustration » (assets/css/cards-illustration.css)
      htmlAttrs: { 'data-cartes': 'plein' },
      // The title and the description come from the dictionary (app.vue).
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      ],
      link: [
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' },
        { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Cinzel:wght@400;500;600;700&family=Crimson+Text:ital,wght@0,400;0,600;1,400&display=swap' }
      ]
    }
  },

  css: [
    '~/assets/css/materials.css',
    '~/assets/css/main.css',
    '~/assets/css/vault.css',
    '~/assets/css/atmosphere.css',
    '~/assets/css/cards.css',
    '~/assets/css/foil.css',
    '~/assets/css/foil-effects.css',
    '~/assets/css/synthesised.css',
    '~/assets/css/card-finishes.css',
    '~/assets/css/cards-illustration.css',
    '~/assets/css/card-detail.css',
    '~/assets/css/altar.css',
    // Last, so that its scrollbars win everywhere (see the file).
    '~/assets/css/scrollbars.css'
  ],

  tailwindcss: {
    cssPath: false,
  },

  components: {
    dirs: [
      {
        path: '~/components/card',
        pathPrefix: false,
      },
      {
        path: '~/components/ui',
        pathPrefix: false,
      },
      // Admin Bot components - each subfolder registered for simple names
      {
        path: '~/components/admin/bot',
        pathPrefix: false,
      },
      {
        path: '~/components/admin/bot/overview',
        pathPrefix: false,
      },
      {
        path: '~/components/admin/bot/commands',
        pathPrefix: false,
      },
      {
        path: '~/components/admin/bot/triggers',
        pathPrefix: false,
      },
      {
        path: '~/components/admin/bot/events',
        pathPrefix: false,
      },
      {
        path: '~/components/admin/bot/settings',
        pathPrefix: false,
      },
      {
        path: '~/components/admin/form',
        pathPrefix: false,
      },
      '~/components'
    ]
  }
})

