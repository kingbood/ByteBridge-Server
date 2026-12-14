const bytes = value => new TextEncoder().encode(value);
const hex = buffer => Array.from(new Uint8Array(buffer), b => b.toString(16).padStart(2, "0")).join("");
const algorithm = { name:"ECDSA", namedCurve:"P-256" };
const params = { name:"ECDSA", hash:"SHA-256" };
export const digest = async value => hex(await crypto.subtle.digest("SHA-256", bytes(value)));
export const secretToken = () => hex(crypto.getRandomValues(new Uint8Array(32)));

export function configured(env) {
  return Boolean(!env.BB_DEMO && env.BB_SIGNING_JWK && env.BB_VERIFY_JWK);
}
export async function seal(env, payload) {
  const key = await crypto.subtle.importKey("jwk",JSON.parse(env.BB_SIGNING_JWK),algorithm,false,["sign"]);
  const signature = await crypto.subtle.sign(params, key, bytes(payload));
  return btoa(String.fromCharCode(...new Uint8Array(signature)));
}
export async function readSigned(env, row) {
  if (!row || !env.BB_VERIFY_JWK) return null;
  try {
    const key = await crypto.subtle.importKey("jwk",JSON.parse(env.BB_VERIFY_JWK),algorithm,false,["verify"]);
    const signature = Uint8Array.from(atob(row.signature),x=>x.charCodeAt(0));
    if (!await crypto.subtle.verify(params,key,signature,bytes(row.payload))) return null;
    const report = JSON.parse(row.payload);
    if (report.id !== row.id || report.lot !== row.lot || report.created !== row.created ||
        report.evidenceHash !== await digest(row.evidence) || report.comparison !== row.comparison ||
        (row.orderId ? await digest(row.orderId) : null) !== report.orderHash) return null;
    return report;
  } catch { return null; }
}
