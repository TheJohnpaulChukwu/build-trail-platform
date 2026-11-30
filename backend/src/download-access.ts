import type {
  StarterInventory,
  DownloadKind,
} from "../../shared/contracts/content/downloads.js";
export interface DownloadAccess {
  read(
    kind: DownloadKind,
    pin: { courseId: string; versionId: string; assetId?: string },
    signal: AbortSignal,
  ): Promise<
    | { kind: "inventory"; data: StarterInventory }
    | {
        kind: "bytes";
        bytes: Buffer;
        filename: string;
        mediaType: "text/plain" | "application/zip";
        sha256: string;
      }
    | { kind: "not-found" | "unavailable" }
  >;
}
