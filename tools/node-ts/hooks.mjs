/**
 * Resolve TypeScript's `.js` import specifiers to the sibling `.ts` file.
 *
 * The packages are written for `tsc` (`verbatimModuleSyntax`), which requires
 * `.js` specifiers. Node's type stripping loads a `.ts` file but does not
 * rewrite those specifiers, so `node tools/psd-corpus/gen_synthetic.mjs` dies
 * on the first in-package import. This hook is the missing rewrite.
 */
export async function resolve(specifier, context, nextResolve) {
  const relative = specifier.startsWith('./') || specifier.startsWith('../');
  if (relative && specifier.endsWith('.js') && context.parentURL) {
    try {
      return await nextResolve(`${specifier.slice(0, -3)}.ts`, context);
    } catch (error) {
      if (error?.code !== 'ERR_MODULE_NOT_FOUND') throw error;
    }
  }
  return nextResolve(specifier, context);
}
