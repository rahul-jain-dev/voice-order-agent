const loopbackHost = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/;

const productionOrigin =
  "https://voice-order-agent-nu.vercel.app";

export function isAllowedLiveTokenOrigin(request: Request) {
  const origin = request.headers.get("origin");

  const allowedOrigins = [
    productionOrigin,
    ...(process.env.ALLOWED_ORIGINS ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  ];
  console.info("Origin validation", {
  receivedOrigin: origin,
  allowedOrigins,
  matches: origin !== null && allowedOrigins.includes(origin),
  environment: process.env.NODE_ENV,
});

  if (origin && allowedOrigins.includes(origin)) {
    return true;
  }

  if (process.env.NODE_ENV !== "development") {
    return false;
  }

  const host = request.headers.get("host");

  return Boolean(
    host &&
      loopbackHost.test(host) &&
      (origin === `http://${host}` ||
        origin === `https://${host}`)
  );
}
