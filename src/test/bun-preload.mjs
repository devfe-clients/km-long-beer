// `bun test` não passa pelo Vite, que é quem fornece este módulo virtual do PWA.
import { plugin } from "bun";

plugin({
  name: "pwa-virtual",
  setup(build) {
    build.module("virtual:pwa-register", () => ({ exports: { registerSW: () => () => Promise.resolve() }, loader: "object" }));
  },
});
