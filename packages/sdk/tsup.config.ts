import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { index: 'src/index.ts', gamepad: 'src/gamepad.ts', navigation: 'src/navigation.ts', llm: 'src/llm.ts', blossom: 'src/blossom.ts', catalog: 'src/catalog.ts', torrent: 'src/torrent.ts', soulseek: 'src/soulseek.ts', rendezvous: 'src/rendezvous.ts' },
  format: ['esm'],
  dts: true,
  sourcemap: true,
  clean: true,
});
