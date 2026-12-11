import { vi } from "vitest";

vi.stubEnv("CONVEX_CLOUD_URL", "http://127.0.0.1:3220");

// password-hash-wasm imports .wasm, which Vitest can't load
vi.mock("password-hash-wasm/argon2id", () => ({
  hashPassword: async (p: string) => `fake:${p}`,
  verifyPassword: async (p: string, h: string) => h === `fake:${p}`,
}));
vi.mock("password-hash-wasm/scrypt", () => ({ verifyPassword: async () => false }));
