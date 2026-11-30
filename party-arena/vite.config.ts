import { defineConfig } from "vite";
export default defineConfig({
  build: {
    target: "es2020",
    rollupOptions: {
      input: { host: "index.html", controller: "controller.html" },
    },
  },
});
