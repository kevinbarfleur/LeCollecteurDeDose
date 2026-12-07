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
  },
  compatibilityDate: '2025-05-15',
  vite: {
    server: { hmr: { host: '127.0.0.1' } },
    // Nuxt disables HMR for SSR; Vite 7 otherwise still opens its own WebSocket listener.
    $server: { server: { ws: false } },
  },
  devtools: { enabled: process.env.ALTAR_STUDY !== '1' },
  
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
    locales: [{ code: 'fr', name: 'Français', file: 'fr.json' }],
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
      // The 3D Altar (and its rituals) outside development; the 2D seal otherwise.
      altar3d: process.env.NUXT_PUBLIC_ALTAR_3D === 'true',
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
      title: 'Le Collecteur de Dose',
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'description', content: 'Collection de cartes Path of Exile pour Twitch' }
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
    '~/assets/css/cards-illustration.css',
    '~/assets/css/card-detail.css',
    '~/assets/css/altar.css'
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

