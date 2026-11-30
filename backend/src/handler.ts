import { WorkspaceReadQuerySchema } from "../../shared/contracts/workspace-read.js";
import { SetChecklistCommandSchema } from "../../shared/contracts/checklist-answers.js";
import {
  ProgressReadQuerySchema,
  ReflectionReadQuerySchema,
} from "../../shared/contracts/progress-read.js";
import type { ProgressReadAccess } from "./progress-read-access.js";
import type { DownloadAccess } from "./download-access.js";
import {
  parseDownloadQuery,
  type DownloadKind,
} from "../../shared/contracts/content/downloads.js";
import type { ContentAccess } from "./content-access.js";
import {
  parseContentQuery,
  type ContentKind,
} from "../../shared/contracts/content/read.js";
import {
  SetLessonStatusCommandSchema,
  SetReviewFlagCommandSchema,
} from "../../shared/contracts/lesson-progress.js";
import { randomUUID } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import type { AccountAccess } from "./account-access.js";
import type { LessonAccess } from "./lesson-access.js";
import { StartLessonCommandSchema } from "../../shared/contracts/start-lesson.js";
import { readJsonBody } from "./read-json-body.js";

function json(response: ServerResponse, status: number, body: unknown): void {
  response.statusCode = status;
  response.setHeader("content-type", "application/json; charset=utf-8");
  response.end(JSON.stringify(body));
}
export type NodeHandler = (
  request: IncomingMessage,
  response: ServerResponse,
) => Promise<void>;

export type RequestCompletion = Readonly<{
  event: "request_completed";
  requestId: string;
  method: string;
  path: string;
  status: number;
  durationMs: number;
}>;
export type CompletionLogger = (event: RequestCompletion) => void;
const stdoutLogger: CompletionLogger = (event) => {
  process.stdout.write(`${JSON.stringify(event)}\n`);
};

export function createHandler(
  config: Readonly<{ release: string; requestTimeoutMs: number }>,
  accountAccess: AccountAccess,
  logger: CompletionLogger = stdoutLogger,
  lessonAccess?: LessonAccess,
  contentAccess?: ContentAccess,
  downloadAccess?: DownloadAccess,
  progressReadAccess?: ProgressReadAccess,
): NodeHandler {
  return async (
    request: IncomingMessage,
    response: ServerResponse,
  ): Promise<void> => {
    const requestId = randomUUID();
    const started = performance.now();
    const path = (request.url ?? "").split("?")[0] ?? "";
    const contentRoutes: Record<string, ContentKind> = {
      "/api/v1/content/courses": "courses",
      "/api/v1/content/course": "course",
      "/api/v1/content/outline": "outline",
      "/api/v1/content/lesson": "lesson",
      "/api/v1/content/reference": "reference",
    };
    const contentKind = contentRoutes[path];
    const downloadRoutes: Record<string, DownloadKind> = {
      "/api/v1/content/starter": "starter",
      "/api/v1/content/file": "file",
      "/api/v1/content/archive": "archive",
    };
    const downloadKind = downloadRoutes[path];
    const isSummaryRead = path === "/api/v1/lessons/summary";
    const isWorkspaceRead = path === "/api/v1/lessons/workspace";
    const isReflectionRead = path === "/api/v1/lessons/reflection";
    const isEvidenceRead = path === "/api/v1/lessons/evidence";
    const isNoteRead = path === "/api/v1/lessons/notes";
    const isChecklistRead = path === "/api/v1/lessons/checklists";
    const isProgressRead =
      path === "/api/v1/lessons/progress" ||
      isChecklistRead ||
      isNoteRead ||
      isReflectionRead ||
      isEvidenceRead ||
      isWorkspaceRead ||
      isSummaryRead;
    const isLessonMutation = [
      "/api/v1/lessons/checklist",
      "/api/v1/lessons/start",
      "/api/v1/lessons/status",
      "/api/v1/lessons/review",
    ].includes(path);
    const safePath =
      path === "/api/v1/health" ||
      path === "/api/v1/me" ||
      isLessonMutation ||
      isProgressRead ||
      contentKind ||
      downloadKind
        ? path
        : "[unmatched]";
    const safeMethod = [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "HEAD",
      "OPTIONS",
    ].includes(request.method ?? "")
      ? (request.method ?? "OTHER")
      : "OTHER";
    response.once("finish", () => {
      try {
        logger({
          event: "request_completed",
          requestId,
          method: safeMethod,
          path: safePath,
          status: response.statusCode,
          durationMs: Math.round((performance.now() - started) * 100) / 100,
        });
      } catch {
        // A broken telemetry sink must not turn an acknowledged request into a crash.
        process.stderr.write("Request completion logging unavailable\n");
      }
    });
    response.setHeader("cache-control", "no-store");
    response.setHeader("x-request-id", requestId);
    response.setHeader("x-content-type-options", "nosniff");
    const fail = (status: number, code: string, message: string) =>
      json(response, status, {
        ...(isLessonMutation ? { ok: false } : {}),
        error: { code, message, requestId },
      });
    try {
      if (
        path !== "/api/v1/health" &&
        path !== "/api/v1/me" &&
        !isLessonMutation &&
        !isProgressRead &&
        !contentKind &&
        !downloadKind
      ) {
        fail(404, "NOT_FOUND", "Not found");
        return;
      }
      const allowedMethod = isLessonMutation ? "POST" : "GET";
      if (request.method !== allowedMethod) {
        response.setHeader("allow", allowedMethod);
        fail(405, "METHOD_NOT_ALLOWED", "Method not allowed");
        return;
      }
      if (path === "/api/v1/health") {
        json(response, 200, { status: "ok", release: config.release });
        return;
      }
      if (downloadKind) {
        let query;
        try {
          if ((request.url?.length ?? 0) > 2048) throw Error("Long query");
          query = parseDownloadQuery(
            downloadKind,
            new URL(request.url!, "http://local").searchParams,
          );
        } catch {
          fail(400, "INVALID_INPUT", "Invalid download query");
          return;
        }
        if (!downloadAccess) {
          fail(503, "RETRYABLE_FAILURE", "Service temporarily unavailable");
          return;
        }
        const result = await downloadAccess.read(
          downloadKind,
          query,
          AbortSignal.timeout(config.requestTimeoutMs),
        );
        if (result.kind === "inventory") json(response, 200, result.data);
        else if (result.kind === "bytes") {
          response.statusCode = 200;
          response.setHeader("content-type", result.mediaType);
          response.setHeader(
            "content-disposition",
            `attachment; filename="download${result.mediaType === "application/zip" ? ".zip" : ""}"; filename*=UTF-8''${encodeURIComponent(result.filename).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16))}`,
          );
          response.setHeader("content-length", result.bytes.length);
          response.setHeader("x-content-sha256", result.sha256);
          response.end(result.bytes);
        } else if (result.kind === "not-found")
          fail(404, "NOT_FOUND", "Not found");
        else fail(503, "RETRYABLE_FAILURE", "Download temporarily unavailable");
        return;
      }
      if (contentKind) {
        let query;
        try {
          if ((request.url?.length ?? 0) > 2048) throw new Error("Long query");
          query = parseContentQuery(
            contentKind,
            new URL(request.url!, "http://local").searchParams,
          );
        } catch {
          fail(400, "INVALID_INPUT", "Invalid content query");
          return;
        }
        if (!contentAccess) {
          fail(503, "RETRYABLE_FAILURE", "Service temporarily unavailable");
          return;
        }
        const result = await contentAccess.read(
          query,
          AbortSignal.timeout(config.requestTimeoutMs),
        );
        if (result.kind === "success") json(response, 200, result.data);
        else if (result.kind === "not-found")
          fail(404, "NOT_FOUND", "Not found");
        else fail(503, "RETRYABLE_FAILURE", "Service temporarily unavailable");
        return;
      }
      const authorization = request.headers.authorization;
      const bearer = authorization?.match(/^Bearer ([A-Za-z0-9._~-]+)$/i)?.[1];
      if (!bearer || bearer.length > 8192) {
        fail(401, "UNAUTHENTICATED", "Sign in required");
        return;
      }
      const deadline = AbortSignal.timeout(config.requestTimeoutMs);
      if (isProgressRead) {
        const params = new URL(request.url!, "http://local").searchParams;
        const query = (
          isWorkspaceRead || isSummaryRead
            ? WorkspaceReadQuerySchema
            : isReflectionRead
              ? ReflectionReadQuerySchema
              : ProgressReadQuerySchema
        ).safeParse(Object.fromEntries(params));
        if (
          !query.success ||
          [...params].length !==
            (isWorkspaceRead || isSummaryRead ? 1 : isReflectionRead ? 3 : 2) ||
          request.url!.length > 2048
        ) {
          fail(400, "INVALID_INPUT", "Invalid progress query");
          return;
        }
        const result =
          isWorkspaceRead || isSummaryRead
            ? await progressReadAccess?.[
                isSummaryRead ? "summary" : "workspace"
              ](bearer, query.data.courseId, deadline)
            : isReflectionRead
              ? await progressReadAccess?.reflection(
                  bearer,
                  ReflectionReadQuerySchema.parse(query.data),
                  deadline,
                )
              : await progressReadAccess?.[
                  isEvidenceRead
                    ? "evidence"
                    : isNoteRead
                      ? "notes"
                      : isChecklistRead
                        ? "checklists"
                        : "read"
                ](bearer, ProgressReadQuerySchema.parse(query.data), deadline);
        if (result?.kind === "success") json(response, 200, result.data);
        else if (result?.kind === "unauthenticated")
          fail(401, "UNAUTHENTICATED", "Sign in required");
        else if (result?.kind === "forbidden")
          fail(403, "FORBIDDEN", "Account unavailable");
        else if (result?.kind === "not-found")
          fail(404, "NOT_FOUND", "Not found");
        else fail(503, "RETRYABLE_FAILURE", "Progress temporarily unavailable");
        return;
      }
      if (isLessonMutation) {
        if (
          !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(
            request.headers["content-type"] ?? "",
          )
        ) {
          fail(400, "INVALID_INPUT", "A JSON request body is required");
          return;
        }
        let body: unknown;
        try {
          body = await readJsonBody(request, deadline);
        } catch {
          response.setHeader("connection", "close");
          fail(400, "INVALID_INPUT", "Invalid or incomplete JSON request body");
          return;
        }
        let schema:
          | typeof SetChecklistCommandSchema
          | typeof StartLessonCommandSchema
          | typeof SetLessonStatusCommandSchema
          | typeof SetReviewFlagCommandSchema = StartLessonCommandSchema;
        if (path === "/api/v1/lessons/status")
          schema = SetLessonStatusCommandSchema;
        else if (path === "/api/v1/lessons/review")
          schema = SetReviewFlagCommandSchema;
        if (path === "/api/v1/lessons/checklist")
          schema = SetChecklistCommandSchema;
        const command = schema.safeParse(body);
        if (
          !command.success ||
          request.headers["idempotency-key"] !== command.data.mutationId
        ) {
          fail(400, "INVALID_INPUT", "Invalid command or idempotency key");
          return;
        }
        if (!lessonAccess) {
          fail(503, "RETRYABLE_FAILURE", "Service temporarily unavailable");
          return;
        }
        let started;
        if (path === "/api/v1/lessons/checklist") {
          started = await lessonAccess.checklist(
            bearer,
            SetChecklistCommandSchema.parse(command.data),
            deadline,
          );
        } else if (path === "/api/v1/lessons/start") {
          started = await lessonAccess.start(
            bearer,
            StartLessonCommandSchema.parse(command.data),
            deadline,
          );
        } else if (path === "/api/v1/lessons/status") {
          started = await lessonAccess.edit(
            bearer,
            "set_lesson_status",
            SetLessonStatusCommandSchema.parse(command.data),
            deadline,
          );
        } else {
          started = await lessonAccess.edit(
            bearer,
            "set_review_flag",
            SetReviewFlagCommandSchema.parse(command.data),
            deadline,
          );
        }
        if (started.kind !== "result") {
          if (started.kind === "unauthenticated")
            fail(401, "UNAUTHENTICATED", "Sign in required");
          else if (started.kind === "forbidden")
            fail(403, "FORBIDDEN", "Account unavailable");
          else
            fail(503, "RETRYABLE_FAILURE", "Service temporarily unavailable");
          return;
        }
        if (started.result.ok) {
          json(response, 200, { ...started.result, requestId });
          return;
        }
        const statuses = {
          UNAUTHENTICATED: 401,
          FORBIDDEN: 403,
          INVALID_INPUT: 400,
          NOT_FOUND: 404,
          WORKSPACE_CHANGED: 409,
          CONFLICT: 409,
          IDEMPOTENCY_MISMATCH: 409,
          QUOTA_EXCEEDED: 409,
          RATE_LIMITED: 429,
          RETRYABLE_FAILURE: 503,
        } as const;
        const error = started.result.error;
        if (error.retryAfterSeconds)
          response.setHeader("retry-after", String(error.retryAfterSeconds));
        json(response, statuses[error.code], {
          ok: false,
          error: { ...error, requestId },
        });
        return;
      }
      const result = await accountAccess.read(bearer, deadline);
      switch (result.kind) {
        case "success":
          json(response, 200, result.account);
          return;
        case "unauthenticated":
          fail(401, "UNAUTHENTICATED", "Sign in required");
          return;
        case "forbidden":
          fail(403, "FORBIDDEN", "Account unavailable");
          return;
        case "unavailable":
          fail(503, "RETRYABLE_FAILURE", "Service temporarily unavailable");
          return;
      }
    } catch {
      fail(503, "RETRYABLE_FAILURE", "Service temporarily unavailable");
    }
  };
}
