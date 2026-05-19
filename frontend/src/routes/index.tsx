import { createFileRoute, redirect } from "@tanstack/react-router";
import { USER_STORAGE_KEY } from "@/lib/api";

export const Route = createFileRoute("/")({
  beforeLoad: () => {
    if (typeof window !== "undefined") {
      const raw = localStorage.getItem(USER_STORAGE_KEY);
      if (raw) {
        try {
          const user = JSON.parse(raw) as { role?: string };
          throw redirect({ to: user.role === "admin" ? "/admin/dashboard" : "/employee/dashboard" });
        } catch (error) {
          if ((error as { isRedirect?: boolean }).isRedirect) throw error;
        }
      }
    }
    throw redirect({ to: "/login" });
  },
  component: () => null,
});
