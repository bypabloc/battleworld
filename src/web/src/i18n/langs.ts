/** Every language of the site. To add one: add it here and create locales/<code>/ with the same files as locales/es/. */
export const LANGS = ['es', 'en', 'pt'] as const;
export type Lang = (typeof LANGS)[number];
/** The name each language gives itself, and the regional tag used for the page, dates and plurals. */
export const LANG_INFO: Record<Lang, { name: string; tag: string }> = {
  es: { name: 'Español', tag: 'es-419' },
  en: { name: 'English', tag: 'en-US' },
  pt: { name: 'Português', tag: 'pt-BR' },
};
