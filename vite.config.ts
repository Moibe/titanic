import adapter from '@sveltejs/adapter-auto';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			adapter: adapter()
		})
	],
	// `strictPort`: el proyecto vive en 5100 siempre; sin eso Vite se corre al
	// siguiente puerto libre y acabas mirando otra app en esa pestaña.
	server: { port: 5100, strictPort: true },
	preview: { port: 5100, strictPort: true },
	optimizeDeps: {
		include: ['d3-geo', 'd3-selection', 'd3-zoom', 'topojson-client']
	}
});
