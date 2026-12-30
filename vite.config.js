import {placeSearchHandler} from "./server/booking/place-search.mjs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
import { readFile } from "node:fs/promises";
import { frontendPrivacyGuard } from "./frontendPrivacyGuard.js";
import { withContact, version } from "./src/legal/content.mjs";

const contact = process.env.UTOPY_MARKET_PUBLIC_CONTACT || "";
const docs = withContact(contact);
// Give non-JS reviewers the same text as the interactive application.
function legalDocuments() {
  const escape = value => value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return {
    name: "market-legal-html", apply: "build", enforce: "post",
    generateBundle(_, bundle) {
      const shell = bundle["index.html"]?.source;
      if (typeof shell !== "string" || !shell.includes('<div id="root"></div>')) this.error("Missing Market shell");
      const links = Object.entries(docs).map(([slug,[title]]) => `<a href="/${slug}">${escape(title)}</a>`).join(" · ");
      for (const [slug,[title,...sections]] of Object.entries(docs)) {
        const content = sections.map(([h,p],i) => `<section id="s${i}"><h2>${escape(h)}</h2><p>${escape(p)}</p></section>`).join("");
        const html = shell.replace(/<title>.*?<\/title>/s, `<title>${escape(title)} · MS Market</title>`)
          .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "")
          .replace(/<meta\s+(?:property="og:|name="(?:twitter:|description"))[^>]*>/g, "")
          .replace(/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="https://market.utopy.live/${slug}">`)
          .replace('<div id="root"></div>', `<div id="root"><main class="ut-legal"><h1>${escape(title)}</h1><small>Vigencia · ${version}</small>${content}<footer>${links}</footer></main></div>`);
        this.emitFile({ type:"asset", fileName:slug+".html", source:html });
      }
    },
  };
}

// Middleware contract tests and parallel dev servers must not invalidate the
// dependency files of the browser's running server (504 Outdated Optimize Dep).
const viteCli = process.argv.some(value => /[/\\]vite[/\\]bin[/\\]vite\.js$/.test(value));
const portArgument = process.argv.indexOf('--port');
const cachePort = portArgument >= 0 && /^\d+$/.test(process.argv[portArgument + 1] || '') ? process.argv[portArgument + 1] : '5173';

function liveNodeDevProxy() {
  return {
    name: "utopy-live-node-dev-proxy",
    configureServer(server) {
      server.middlewares.use("/api/places/v1",placeSearchHandler);
      server.middlewares.use("/api/node-live.php", async (request, response) => {
        try {
          const requestUrl = new URL(request.url || "", "http://localhost");
          const node = requestUrl.searchParams.get("node") || "";
          const resource = requestUrl.searchParams.get("resource") || "";
          if (!node || !["manifest", "catalog", "profile"].includes(resource)) {
            response.statusCode = 400;
            response.setHeader("Content-Type", "application/json; charset=utf-8");
            response.end(JSON.stringify({ ok: false, error: "invalid_request" }));
            return;
          }

          const registry = JSON.parse(
            await readFile(new URL("./public/utopy-bootstrap-nodes.json", import.meta.url), "utf8"),
          );
          const source = (registry.sources || []).find(
            (entry) => entry.enabled !== false && String(entry.id) === node,
          );
          const key = `remote${resource[0].toUpperCase()}${resource.slice(1)}Url`;
          const remoteUrl = source?.[key];
          if (!remoteUrl || !String(remoteUrl).startsWith("https://")) {
            response.statusCode = 404;
            response.setHeader("Content-Type", "application/json; charset=utf-8");
            response.end(JSON.stringify({ ok: false, error: "node_not_registered" }));
            return;
          }

          const upstream = await fetch(remoteUrl, {
            headers: { Accept: "application/json" },
            redirect: "error",
            signal: AbortSignal.timeout(12_000),
          });
          const body = await upstream.text();
          JSON.parse(body);
          response.statusCode = upstream.status;
          response.setHeader("Content-Type", "application/json; charset=utf-8");
          response.setHeader("Cache-Control", "no-store");
          response.end(body);
        } catch {
          response.statusCode = 502;
          response.setHeader("Content-Type", "application/json; charset=utf-8");
          response.end(JSON.stringify({ ok: false, error: "upstream_unavailable" }));
        }
      });
    },
  };
}

export default defineConfig({
  define: { __MARKET_PUBLIC_CONTACT__: JSON.stringify(contact) },
  // Apache protects .private paths. Give only the public JS bundle a neutral name.
  build: {rollupOptions:{output:{chunkFileNames: chunk =>
    chunk.name === 'contract.private' ? 'assets/rental-documents-[hash].js' : 'assets/[name]-[hash].js'
  }}},
  cacheDir: `node_modules/.vite/${viteCli ? `market-${cachePort}` : 'contract-tools'}`,
  // Prebundle lazy map dependencies in development so their first request cannot
  // invalidate the dependency graph during navigation. The browser still loads
  // the geographic engine only when its lazy view is opened.
  optimizeDeps: { include: ['leaflet', 'react-leaflet'] },
  server: {
    proxy: {
      '/api/mobility': { target: process.env.UTOPY_COMMUNICATION_PROXY || 'http://127.0.0.1:8787', changeOrigin: false },
      '/api/communication': {
        target: process.env.UTOPY_COMMUNICATION_PROXY || 'http://127.0.0.1:8787',
        changeOrigin: false,
      },
    },
  },
  plugins: [
    legalDocuments(),
    frontendPrivacyGuard(),
    liveNodeDevProxy(),
    react(),
    tailwindcss(),

    VitePWA({
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.js",
      registerType: "autoUpdate",

      includeAssets: [
        "favicon.ico",
        "apple-touch-icon.png",
        "icons/icon-192.png",
        "icons/icon-512.png",
      ],

      manifest: {
        name: "UTOPY · MS Market",
        short_name: "UTOPY",
        description: "Personas, comunidades y capacidades conectadas. MS Market como motor comercial.",
        // Preserve the installed app identifier while using one canonical entry.
        id: "/mt",
        start_url: "/",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        theme_color: "#000000",
        background_color: "#000000",

        icons: [
          {
            src: "/icons/icon-192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "/icons/icon-512.png",
            sizes: "512x512",
            type: "image/png",
          },
          {
            src: "/icons/icon-512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },

      injectManifest: {
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        globIgnores: ["**/lua-node.json"],

        globPatterns: [
          "**/*.{js,css,html,ico,png,jpg,jpeg,svg,webp,mp3,json,gif}",
        ],
      },
    }),
  ],
});
