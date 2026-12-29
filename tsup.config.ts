import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/server.ts"],

  format: ["esm"], // Keep this as ESM

  target: "esnext",

  outDir: "dist",

  clean: true,

  bundle: true,

  splitting: false,

  // It loads an ES module with require(), which Vercel refuses: the server would
  // not start. Bundled, there is nothing left to load.
  noExternal: ["sanitize-html"],

  sourcemap: true,

  // Add this banner to shim require() for CJS dependencies

  banner: {
    js: `

   import { createRequire } from 'module';

   const require = createRequire(import.meta.url);

  `,
  },
});
