import { defineConfig, bindings } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'leanpulse-sync',
    compatibilityDate: '2026-12-03',
    compatibilityFlags: ['nodejs_compat'],
    entrypoint: './src/index.ts',
    domains: ['leanpulse.equilibrium1208.com'],
    workersDev: false,
    observability: {
      enabled: true,
      logs: {
        enabled: true,
        headSamplingRate: 1,
      },
      traces: {
        enabled: true,
        headSamplingRate: 0.1,
      },
    },
    env: {
      VAULT_DB: bindings.d1({
        id: 'ebb17380-08d3-4070-919f-867458e70a3b',
        name: 'leanpulse-cloud-vault',
      }),
    },
  },
});
