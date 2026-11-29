import { readFile } from "node:fs/promises";
import { compile, compileModule } from "svelte/compiler";
import { transform } from "esbuild";

// Shared esbuild plugin for Svelte 5 (.svelte components + .svelte.ts runes modules).
// Inlines component <style> blocks with css: "injected" so the BGS single-file
// viewer bundle needs no extra stylesheet dependency.
export function sveltePlugin() {
  return {
    name: "svelte5",
    setup(build) {
      build.onLoad({ filter: /\.svelte$/ }, async (args) => {
        const source = await readFile(args.path, "utf8");
        const { js, warnings } = compile(source, {
          filename: args.path,
          generate: "client",
          css: "injected",
        });
        return {
          contents: js.code,
          loader: "js",
          warnings: warnings
            .filter((w) => !w.code.startsWith("a11y_"))
            .map((w) => ({
              text: w.message,
              location: w.start
                ? {
                    file: args.path,
                    line: w.start.line,
                    column: w.start.column,
                  }
                : null,
            })),
        };
      });
      build.onLoad({ filter: /\.svelte\.ts$/ }, async (args) => {
        const raw = await readFile(args.path, "utf8");
        const stripped = await transform(raw, {
          loader: "ts",
          target: "esnext",
          sourcefile: args.path,
        });
        const { js } = compileModule(stripped.code, {
          filename: args.path,
          generate: "client",
        });
        return { contents: js.code, loader: "js" };
      });
    },
  };
}
