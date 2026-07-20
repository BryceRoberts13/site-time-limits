import { defineConfig } from "vite";
import { crx } from "@crxjs/vite-plugin";
import manifest from "./manifest.json";

export default defineConfig({
  plugins: [crx({ manifest })],
  server: {
    cors: {
      origin: [/chrome-extension:\/\//],
    },
    // Required for CRXJS HMR websocket with Chrome extensions (Vite 6+).
    legacy: {
      skipWebSocketTokenCheck: true,
    },
  },
  test: {
    environment: "node",
    globals: true,
  },
});
