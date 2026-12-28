const loopbackHost = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/;

export function isAllowedLiveTokenOrigin(request: Request) {
  const origin = request.headers.get("origin");
  const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((allowedOrigin) => allowedOrigin.trim())
    .filter(Boolean);

  if (origin && allowedOrigins.includes(origin)) return true;
  if (process.env.NODE_ENV !== "development") return false;

  const host = request.headers.get("host");
  return Boolean(
    host &&
      loopbackHost.test(host) &&
      (origin === `http://${host}` || origin === `https://${host}`),
  );
}
