import type { LoginInput, RegisterInput, User } from "@pulse/shared";
import { apiFetch } from "./client.js";

interface AuthResponse {
  token: string;
  user: User;
  permissions: string[];
}

export function login(input: LoginInput) {
  return apiFetch<AuthResponse>("/auth/login", { method: "POST", body: JSON.stringify(input) });
}

export function register(input: RegisterInput) {
  return apiFetch<AuthResponse>("/auth/register", { method: "POST", body: JSON.stringify(input) });
}

export function fetchMe() {
  return apiFetch<{ user: User; permissions: string[] }>("/auth/me");
}
