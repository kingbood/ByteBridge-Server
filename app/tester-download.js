// The same release location is served by both Pages and the pilot. Never
// accept a download URL, a filename or a listing ticket from a manifest.
export function isPublicTester(hash) {
  return hash === "#tester" || hash === "#tester-guide";
}

export async function publishedTester(signal, request = fetch) {
  const options = {signal, cache:"no-store", credentials:"omit", redirect:"error"};
  const manifest = await request("./tester-release.json", options);
  if (!manifest.ok) throw Error("Нет сведений о выпуске");
  const {version} = await manifest.json();
  if (typeof version !== "string" || !/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(version))
    throw Error("Версия не определена");

  const href = "./ByteBridge-Setup.exe?v=" + version;
  const file = await request(href, {...options, method:"HEAD"});
  const mime = file.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (!file.ok || !["application/octet-stream", "application/x-msdownload", "application/x-msdos-program", "application/vnd.microsoft.portable-executable"].includes(mime)
    || file.headers.get("content-length") === "0") throw Error("Нет установщика");
  return {version, href};
}
