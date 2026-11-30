/** Only public course destinations can be resumed; reject encoded separators and callback loops. */
export function safeReturnPath(value: string | null): string {
  if (
    !value ||
    value.length > 2048 ||
    // Reject invisible controls and backslashes before URL normalization.
    // eslint-disable-next-line no-control-regex
    /[\\\u0000-\u0020]/u.test(value) ||
    /%(?:25|2f|5c|0[0-9a-f]|1[0-9a-f])/i.test(value)
  )
    return "/courses";
  if (!/^\/courses(?:\/|\?|#|$)/.test(value)) return "/courses";
  try {
    const url = new URL(value, "https://buildtrail.invalid");
    if (
      url.origin !== "https://buildtrail.invalid" ||
      !/^\/courses(?:\/|$)/.test(url.pathname)
    )
      return "/courses";
    return url.pathname + url.search + url.hash;
  } catch {
    return "/courses";
  }
}
