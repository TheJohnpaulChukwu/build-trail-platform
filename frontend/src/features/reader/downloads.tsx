import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { StarterInventorySchema } from "../../../../shared/contracts/content/downloads.js";
import styles from "./downloads.module.css";

export function downloadUrl(
  kind: "starter" | "file" | "archive",
  courseId: string,
  versionId: string,
  assetId?: string,
) {
  const query = new URLSearchParams({ courseId, versionId });
  if (assetId) query.set("assetId", assetId);
  return `/api/v1/content/${kind}?${query}`;
}
function responseFilename(header: string | null, fallback: string) {
  try {
    const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header ?? "")?.[1];
    const name = encoded ? decodeURIComponent(encoded) : fallback;
    return name &&
      name !== "." &&
      name !== ".." &&
      // Reject header filenames containing path separators or control bytes.
      // eslint-disable-next-line no-control-regex
      !/[\\/\x00-\x1f\x7f]/.test(name)
      ? name
      : fallback;
  } catch {
    return fallback;
  }
}
/** Fetch first so an API failure is shown in the reader instead of saved as a file. */
export function DownloadButton({
  href,
  filename = "download",
  archive = false,
  children,
}: {
  href: string;
  filename?: string;
  archive?: boolean;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [failed, setFailed] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  async function download() {
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setFailed(false);
    setStatus("");
    const timeout = setTimeout(() => controller.abort(), 30_000);
    try {
      const response = await fetch(href, {
        signal: controller.signal,
        credentials: "omit",
        cache: "no-store",
      });
      const type = response.headers.get("content-type")?.split(";")[0];
      if (!response.ok || type !== (archive ? "application/zip" : "text/plain"))
        throw new Error("Download unavailable");
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = responseFilename(
        response.headers.get("content-disposition"),
        filename,
      );
      document.body.append(link);
      link.click();
      link.remove();
      // Leave time for the browser to consume the URL before releasing its bytes.
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setStatus("Download started.");
    } catch {
      setFailed(true);
      setStatus("Download unavailable. Please try again.");
    } finally {
      clearTimeout(timeout);
      pending.current = null;
      setBusy(false);
    }
  }
  return (
    <span className={styles.download}>
      <button disabled={busy} onClick={() => void download()}>
        {children}
      </button>
      {busy && <span role="status"> Preparing download…</span>}
      {status && <span role={failed ? "alert" : "status"}> {status}</span>}
    </span>
  );
}
export function StarterDownloads({
  courseId,
  versionId,
}: {
  courseId: string;
  versionId: string;
}) {
  const query = useQuery({
    queryKey: ["content", "/api/v1", "starter", courseId, versionId],
    queryFn: async ({ signal }) => {
      const response = await fetch(
        downloadUrl("starter", courseId, versionId),
        {
          signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
          credentials: "omit",
          cache: "no-store",
        },
      );
      if (!response.ok) throw new Error("Starter unavailable");
      const result = StarterInventorySchema.parse(await response.json());
      if (result.courseId !== courseId || result.versionId !== versionId)
        throw new Error("Edition mismatch");
      return result;
    },
    retry: false,
  });
  return (
    <section className={styles.starter} aria-label="Starter files">
      <h2>Starter files</h2>
      {query.isPending && <p role="status">Loading starter files…</p>}
      {query.isError && (
        <div role="alert">
          <p>Could not load starter files.</p>
          <button onClick={() => void query.refetch()}>
            Retry starter files
          </button>
        </div>
      )}
      {query.data &&
        (query.data.files.length === 0 ? (
          <p>No starter files in this edition.</p>
        ) : (
          <>
            <p>
              Edition {query.data.version}. The ZIP keeps the folder structure
              ready to extract.
            </p>
            <DownloadButton
              href={downloadUrl("archive", courseId, versionId)}
              filename={`starter-${query.data.version}.zip`}
              archive
            >
              Download starter ZIP
            </DownloadButton>
            <details>
              <summary>Individual files ({query.data.files.length})</summary>
              <ul>
                {query.data.files.map((file) => (
                  <li key={file.assetId}>
                    <DownloadButton
                      href={downloadUrl(
                        "file",
                        courseId,
                        versionId,
                        file.assetId,
                      )}
                      filename={file.path.split("/").at(-1)!}
                    >
                      {file.path}
                    </DownloadButton>
                    <small> {file.bytes.toLocaleString()} bytes</small>
                  </li>
                ))}
              </ul>
            </details>
          </>
        ))}
    </section>
  );
}
