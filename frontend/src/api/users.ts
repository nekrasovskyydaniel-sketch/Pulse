import type { User } from "@pulse/shared";
import { apiFetch } from "./client.js";

export function listUsers() {
  return apiFetch<User[]>("/users");
}
