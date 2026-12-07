/**
 * Locales generated from template.json rather than translated by hand.
 * en-GB is the British spelling of the US source (generateBritishEnglish.cjs)
 * and lists only the strings that differ, so it is never "incomplete" and
 * never edited: change the rules in britishSpelling.cjs instead.
 */
const GENERATED_LOCALES = ['en-GB'];

const isGeneratedLocale = (code) => GENERATED_LOCALES.includes(code);

module.exports = { isGeneratedLocale };
