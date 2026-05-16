export type ApiEnvelope<T> = {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
};

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export const apiBase = (
  (import.meta as any).env?.VITE_API_URL || "/api"
).replace(/\/$/, "");

type RequestOptions = RequestInit & {
  timeoutMs?: number;
};

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(
    () => controller.abort(),
    options.timeoutMs || 8000,
  );
  const headers = new Headers(options.headers || {});
  const token = localStorage.getItem("stagehub_token");

  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  try {
    const response = await fetch(`${apiBase}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
    });
    const payload = (await response.json().catch(() => ({}))) as
      | ApiEnvelope<T>
      | any;

    if (!response.ok || payload.success === false) {
      throw new ApiError(
        payload.message || payload.error || mapApiError(response.status),
        response.status,
      );
    }

    return (payload.data ?? payload) as T;
  } finally {
    window.clearTimeout(timeout);
  }
}

export function mapApiError(status: number) {
  if (status === 400) return "Données invalides. Vérifiez le formulaire.";
  if (status === 401) return "Session invalide. Veuillez vous reconnecter.";
  if (status === 403) return "Accès refusé.";
  if (status === 404) return "Ressource introuvable.";
  if (status === 409) return "Conflit de données.";
  if (status === 422) return "Données invalides.";
  if (status === 429) return "Trop de requêtes. Réessayez dans un moment.";
  if (status >= 500) return "Erreur serveur. Réessayez plus tard.";
  return "Une erreur est survenue.";
}
