/** Lets plain Node run the TypeScript sources: resolves "@/..." and imports without an extension. */
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

registerHooks({
  resolve(specifier, context, next) {
    let file;
    if (specifier.startsWith("@/")) file = path.join(root, specifier.slice(2));
    else if (/^\.\.?\//.test(specifier) && context.parentURL?.startsWith("file:")) file = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
    if (file && !path.extname(file) && existsSync(`${file}.ts`)) return next(pathToFileURL(`${file}.ts`).href, context);
    return next(specifier, context);
  },
});
