import {
  PROPERTY_MEDIA_MAX_BYTES,
  PROPERTY_MEDIA_MIME_TYPES,
} from "@/lib/validators/property";

export interface UploadedPropertyMedia {
  id: string;
  property_id: string;
  storage_path: string;
  kind: "photo" | "video" | "floorplan";
  sort_order: number;
  is_cover: boolean;
  created_at: string;
  public_url: string;
}

export function validatePropertyPhotoFile(file: File): string | null {
  if (!PROPERTY_MEDIA_MIME_TYPES.includes(file.type as (typeof PROPERTY_MEDIA_MIME_TYPES)[number])) {
    return `${file.name}: only JPEG, PNG, and WebP images are allowed.`;
  }
  if (file.size > PROPERTY_MEDIA_MAX_BYTES) {
    return `${file.name}: file size exceeds the 10 MB limit.`;
  }
  return null;
}

export async function uploadPropertyPhoto(
  propertyId: string,
  file: File,
  isCover = false,
): Promise<UploadedPropertyMedia> {
  const validationError = validatePropertyPhotoFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const urlRes = await fetch(`/api/properties/${propertyId}/media/upload-url`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      filename: file.name,
      contentType: file.type,
      size: file.size,
    }),
  });

  const urlPayload = (await urlRes.json()) as {
    data?: { signedUrl: string; token: string; path: string };
    error?: string;
  };
  if (!urlRes.ok || !urlPayload.data) {
    throw new Error(urlPayload.error ?? "Could not create upload URL");
  }

  const uploadRes = await fetch(urlPayload.data.signedUrl, {
    method: "PUT",
    headers: {
      "Content-Type": file.type,
      "x-upsert": "false",
    },
    body: file,
  });

  if (!uploadRes.ok) {
    throw new Error(`Storage upload failed (${uploadRes.status})`);
  }

  const registerRes = await fetch(`/api/properties/${propertyId}/media`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      storage_path: urlPayload.data.path,
      kind: "photo",
      is_cover: isCover,
    }),
  });

  const registerPayload = (await registerRes.json()) as {
    data?: UploadedPropertyMedia;
    error?: string;
  };
  if (!registerRes.ok || !registerPayload.data) {
    throw new Error(registerPayload.error ?? "Could not register uploaded photo");
  }

  return registerPayload.data;
}
