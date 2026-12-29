import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const project = mkdtempSync(join(tmpdir(), 'rpinsight-pages-'))
const output = join(root, 'out')

try {
  // Keep the server build, API routes and developer environment out of the export.
  for (const file of [
    'package.json',
    'package-lock.json',
    'next.config.js',
    'tsconfig.json',
    '.eslintrc.json',
    'postcss.config.mjs',
    'tailwind.config.ts',
    'src',
    'public',
  ]) {
    cpSync(join(root, file), join(project, file), {
      recursive: true,
      filter: (path) => path !== join(root, 'src/app/api') && !basename(path).startsWith('.env'),
    })
  }
  symlinkSync(join(root, 'node_modules'), join(project, 'node_modules'), 'junction')

  execFileSync(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), 'build'], {
    cwd: project,
    stdio: 'inherit',
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      NODE_ENV: 'production',
      NEXT_TELEMETRY_DISABLED: '1',
      RPINSIGHT_PAGES: '1',
      NEXT_PUBLIC_MAPBOX_TOKEN: '',
      NEXT_PUBLIC_MAPBOX_STYLE_URL: '',
    },
  })
  rmSync(output, { recursive: true, force: true })
  cpSync(join(project, 'out'), output, { recursive: true })
  writeFileSync(join(output, '.nojekyll'), '')
} finally {
  rmSync(project, { recursive: true, force: true })
}
