import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Relative paths, so the same build works on the custom domain and under github.io/printmaking.
export default defineConfig({ base: "./", plugins: [react()] });
