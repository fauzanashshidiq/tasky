import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

export const MAX_ATTACHMENT_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB

export const UPLOAD_DIR = path.join(process.cwd(), "uploads");

const ALLOWED_FILE_TYPES: Record<string, { extensions: string[] }> = {
  "application/pdf": { extensions: [".pdf"] },
  "image/png": { extensions: [".png"] },
  "image/jpeg": { extensions: [".jpg", ".jpeg"] },
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": {
    extensions: [".docx"],
  },
};

function hasValidMagicBytes(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 4) return false;

  switch (mimeType) {
    case "application/pdf":
      // %PDF
      return (
        buffer[0] === 0x25 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x44 &&
        buffer[3] === 0x46
      );
    case "image/png":
      // 89 50 4E 47
      return (
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47
      );
    case "image/jpeg":
      // FF D8 FF
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      // PK.. (ZIP archive format untuk DOCX)
      return (
        buffer[0] === 0x50 &&
        buffer[1] === 0x4b &&
        buffer[2] === 0x03 &&
        buffer[3] === 0x04
      );
    default:
      return false;
  }
}

export async function validateAndSaveAttachment(file: File): Promise<
  | {
      ok: true;
      fileName: string;
      storedName: string;
      mimeType: string;
      fileSize: number;
    }
  | { ok: false; error: string }
> {
  if (!file || file.size === 0) {
    return { ok: false, error: "File tidak boleh kosong." };
  }

  if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
    return { ok: false, error: "Ukuran file maksimal 2 MB." };
  }

  const rule = ALLOWED_FILE_TYPES[file.type];
  const ext = path.extname(file.name).toLowerCase();

  if (!rule || !rule.extensions.includes(ext)) {
    return {
      ok: false,
      error: "Tipe file tidak diizinkan. Hanya PDF, PNG, JPG, dan DOCX.",
    };
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  if (!hasValidMagicBytes(buffer, file.type)) {
    return {
      ok: false,
      error: "Isi file tidak cocok dengan format yang diizinkan.",
    };
  }

  await fs.mkdir(UPLOAD_DIR, { recursive: true });

  const storedName = `${crypto.randomUUID()}${ext}`;
  const fullPath = path.join(UPLOAD_DIR, storedName);
  await fs.writeFile(fullPath, buffer);

  return {
    ok: true,
    fileName: path.basename(file.name),
    storedName,
    mimeType: file.type,
    fileSize: buffer.length,
  };
}

export function getAttachmentFullPath(storedName: string): string {
  // path.basename mencegah serangan path traversal (mis. ../../.env)
  return path.join(UPLOAD_DIR, path.basename(storedName));
}

export async function deleteAttachmentFile(storedName: string): Promise<void> {
  const fullPath = getAttachmentFullPath(storedName);
  try {
    await fs.unlink(fullPath);
  } catch {
    // Abaikan jika file fisik sudah tidak ada
  }
}
