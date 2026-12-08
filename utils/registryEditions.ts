export const REGISTRY_DEFAULT_SET = 'poe2'

// The names are keys of the dictionary (catalogue.editions.*), read by the page that lists them.
export const registryEditions = [
  { value: REGISTRY_DEFAULT_SET, labelKey: 'catalogue.editions.poe2', disabled: false },
  { value: 'poe1', labelKey: 'catalogue.editions.poe1', disabled: true, descriptionKey: 'catalogue.editions.unavailable' },
]
