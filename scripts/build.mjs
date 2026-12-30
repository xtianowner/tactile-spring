import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'
import { build } from 'esbuild'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const distDir = resolve(root, 'dist')

rmSync(distDir, { recursive: true, force: true })
mkdirSync(distDir, { recursive: true })

/**
 * Keeps the `./react` entrypoint importing from the built core entrypoint so
 * `timeScale` / `setTimeScale` state is shared across both entrypoints and the
 * React bundle stays minimal.
 */
function externalCorePlugin(targetPath) {
  return {
    name: 'external-core',
    setup(pluginBuild) {
      pluginBuild.onResolve({ filter: /^\.\/spring$/ }, () => ({
        path: targetPath,
        external: true,
      }))
    },
  }
}

const commonOptions = {
  bundle: true,
  minify: true,
  sourcemap: true,
  target: 'es2022',
  legalComments: 'none',
}

// 1. Core entrypoint (ESM + CJS)
await build({
  ...commonOptions,
  entryPoints: [resolve(root, 'src/index.ts')],
  format: 'esm',
  outfile: resolve(distDir, 'index.js'),
})

await build({
  ...commonOptions,
  entryPoints: [resolve(root, 'src/index.ts')],
  format: 'cjs',
  outfile: resolve(distDir, 'index.cjs'),
})

// 2. React entrypoint (ESM + CJS)
await build({
  ...commonOptions,
  entryPoints: [resolve(root, 'src/react.ts')],
  format: 'esm',
  external: ['react'],
  plugins: [externalCorePlugin('./index.js')],
  outfile: resolve(distDir, 'react.js'),
})

await build({
  ...commonOptions,
  entryPoints: [resolve(root, 'src/react.ts')],
  format: 'cjs',
  external: ['react'],
  plugins: [externalCorePlugin('./index.cjs')],
  outfile: resolve(distDir, 'react.cjs'),
})

// 3. Emit TypeScript declarations (.d.ts) and CJS declaration mirrors (.d.cts)
execFileSync('npx', ['tsc', '--project', resolve(root, 'tsconfig.json')], {
  cwd: root,
  stdio: 'inherit',
})

function rewriteCtsImports(filePath) {
  const raw = readFileSync(filePath, 'utf8')
  const rewritten = raw.replace(/from ['"](\.\/[^'"]+)['"]/g, (_, spec) => `from '${spec}.cjs'`)
  writeFileSync(filePath, rewritten, 'utf8')
}

for (const name of ['index', 'spring', 'react', 'useSpring', 'useDrag']) {
  const dts = resolve(distDir, `${name}.d.ts`)
  const dcts = resolve(distDir, `${name}.d.cts`)
  copyFileSync(dts, dcts)
  rewriteCtsImports(dcts)
}

// 4. Report exact minified and gzipped sizes
for (const file of ['index.js', 'index.cjs', 'react.js', 'react.cjs']) {
  const buf = readFileSync(resolve(distDir, file))
  const gz = gzipSync(buf, { level: 9 })
  console.log(`${file.padEnd(10)} ${String(buf.length).padStart(5)} B min  |  ${String(gz.length).padStart(4)} B gzip`)
}
