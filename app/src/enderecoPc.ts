export const USA_SERVIDOR_PC =
  ((import.meta.env.DEV || import.meta.env.MODE === "pc") &&
    (location.hostname === "localhost" || location.hostname === "127.0.0.1")) ||
  (import.meta.env.MODE === "firetv" && location.hostname === "appassets.androidplatform.net");

export function enderecoPc(url: string): string {
  if (!USA_SERVIDOR_PC || !/^https?:\/\//i.test(url)) return url;
  try {
    return new URL(url).origin === location.origin
      ? url
      : "/proxy-stream?u=" + encodeURIComponent(url);
  } catch {
    return url;
  }
}
