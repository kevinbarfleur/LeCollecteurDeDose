// `import.meta.e2e`: true only in the production build of the end-to-end tests (nuxt.config.ts,
// tools/e2e/serve.mjs), replaced at build time; false everywhere else.
interface ImportMeta {
  readonly e2e: boolean
}
