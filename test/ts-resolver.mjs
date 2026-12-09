// Node ESM needs real file names; the Vercel/TS build maps ".js" imports to ".ts" sources.
// Do the same for tests.
export async function resolve(specifier, context, next) {
  try {
    return await next(specifier, context);
  } catch (error) {
    if (specifier.startsWith('.')) {
      if (/\.js$/.test(specifier)) return next(specifier.replace(/\.js$/, '.ts'), context);
      if (!/\.[cm]?[jt]sx?$/.test(specifier)) return next(`${specifier}.ts`, context);
    }
    throw error;
  }
}
