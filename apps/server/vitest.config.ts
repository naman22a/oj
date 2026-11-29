import { transform } from '@swc/core';
import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';

const swcPlugin: Plugin = {
    name: 'swc-typescript-transform',
    enforce: 'pre',

    async transform(code, id) {
        const filename = id.split('?')[0];

        if (
            !filename.endsWith('.ts') ||
            filename.endsWith('.d.ts') ||
            filename.includes('/node_modules/')
        ) {
            return null;
        }

        const result = await transform(code, {
            filename,
            sourceMaps: true,
            jsc: {
                parser: {
                    syntax: 'typescript',
                    decorators: true
                },
                transform: {
                    legacyDecorator: true,
                    decoratorMetadata: true
                },
                target: 'es2022'
            },
            module: {
                type: 'es6'
            }
        });

        return {
            code: result.code,
            map: result.map ?? null
        };
    }
};

export default defineConfig({
    plugins: [swcPlugin],

    test: {
        environment: 'node',
        include: ['tests/**/*.test.ts'],
        setupFiles: ['./tests/setup.ts'],
        testTimeout: 15000,
        hookTimeout: 15000,
        clearMocks: true,
        restoreMocks: true
    }
});
