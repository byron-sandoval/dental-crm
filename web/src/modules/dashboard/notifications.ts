"use server";

import { api, session, ApiError } from "@/lib/api";

export async function readNotifications() {
  const { permissions } = await session();
  if (!permissions.includes("read:dashboard")) throw new ApiError(403);
  const counts = await api<{
    pending: number;
    upcoming: number;
    chats: number;
  }>("/dashboard/notifications");
  return {
    pending: permissions.includes("read:appointments") ? counts.pending : 0,
    upcoming: permissions.includes("read:appointments") ? counts.upcoming : 0,
    chats: permissions.includes("read:conversations") ? counts.chats : 0,
  };
}
