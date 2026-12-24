import "server-only";
import { cache } from "react";
import { api } from "@/lib/api";
import type { Settings } from "./schema";

export const assistantSettings = cache(() => api<Settings>("/ai/config"));
