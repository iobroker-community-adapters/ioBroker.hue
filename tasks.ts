/*!
 * ioBroker tasks
 * Date: 2026-12-04
 *
 * Node >= 22.19 strips the types itself, so this file runs directly: `node tasks.ts`.
 * That only works with erasable syntax - no `enum`, no `namespace`, no `import x = require()` -
 * and, because the package has no `"type": "module"`, with `require()` instead of `import`.
 *
 *   npm run build        all steps
 *   npm run 0-clean      delete build/
 *   npm run 1-backend    compile src/ => build/
 *
 * The tasks of the former gulpfile are not needed anymore:
 *   - io-package.json (version, news) and the changelog in README.md are updated by `npm run release`
 *   - io-package.json and admin/i18n/ are translated by `npm run translate`
 */
'use strict';

// `import type` is erased completely, so these do not turn the file into an ES module
import type * as NodeFs from 'node:fs';
import type * as NodePath from 'node:path';
import type * as NodeChildProcess from 'node:child_process';

const { existsSync, rmSync }: typeof NodeFs = require('node:fs');
const { join }: typeof NodePath = require('node:path');
const { fork }: typeof NodeChildProcess = require('node:child_process');

/** Delete the compiled backend, so no file of a deleted source survives in build/ */
function clean(): void {
    rmSync(join(__dirname, 'build'), { recursive: true, force: true });
}

/** Compile the adapter backend: src/*.ts => build/*.js */
function buildBackend(): Promise<void> {
    return new Promise((resolve, reject) => {
        const script = join(__dirname, 'node_modules', 'typescript', 'bin', 'tsc');
        if (!existsSync(script)) {
            reject(new Error(`Cannot find execution file: ${script}`));
            return;
        }
        const child = fork(script, ['-p', join(__dirname, 'tsconfig.build.json')], { cwd: __dirname });
        child.on('error', reject);
        child.on('close', code => (code ? reject(new Error(`tsc exit code: ${code}`)) : resolve()));
    });
}

if (process.argv.includes('--0-clean')) {
    clean();
} else if (process.argv.includes('--1-backend')) {
    buildBackend().catch((e: unknown) => {
        console.error(`Cannot build backend: ${e as Error}`);
        process.exit(1);
    });
} else {
    clean();
    buildBackend().catch((e: unknown) => {
        console.error(`Cannot build: ${e as Error}`);
        process.exit(1);
    });
}
