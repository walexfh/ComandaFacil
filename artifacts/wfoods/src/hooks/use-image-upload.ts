import { useState, useCallback } from "react";

function getBase() {
  return import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
}

export function useImageUpload() {
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = useCallback(async (file: File): Promise<string | null> => {
    setIsUploading(true);
    setError(null);
    try {
      const token = localStorage.getItem("wfoods_token");
      const base = getBase();

      const reqRes = await fetch(`${base}/api/storage/uploads/request-url`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: file.name,
          size: file.size,
          contentType: file.type,
        }),
      });

      if (!reqRes.ok) throw new Error("Falha ao solicitar URL de upload");
      const { uploadURL, objectPath } = await reqRes.json();

      const uploadRes = await fetch(uploadURL, {
        method: "PUT",
        body: file,
        headers: { "Content-Type": file.type },
      });

      if (!uploadRes.ok) throw new Error("Falha ao enviar arquivo");

      return objectPath as string;
    } catch (e: any) {
      setError(e.message ?? "Erro no upload");
      return null;
    } finally {
      setIsUploading(false);
    }
  }, []);

  return { upload, isUploading, error };
}

export function objectPathToUrl(objectPath: string | null | undefined): string | null {
  if (!objectPath) return null;
  const base = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
  const clean = objectPath.replace(/^\/objects\//, "");
  return `${base}/api/storage/objects/${clean}`;
}
