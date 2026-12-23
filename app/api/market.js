const text = (value, max) => typeof value === "string" ? value.trim().slice(0, max) : "";
export const conditions = ["Б/у", "Новое", "Как новое", "Есть следы использования", "Требует ремонта"];
// The exemption belongs only to the seller's explicit choice. Old listings
// without a condition and "Как новое" still require the usual checks.
export const isNewListing = listing => listing?.condition === "Новое";
export const newListingNotice = "Новое со слов продавца · Не проверено";
export function untestedListing(listing) {
  return isNewListing(listing) && !!listingFields(listing) && !!text(listing.name, 180) &&
    !["hardwareCheck","laptopReport","reportId","notebookPin","notebookSeal","modelReview","testerDraft","testId"]
      .some(key => listing[key]!=null);
}
// Links only. No third-party player, tracking script or server-side URL fetch.
export function productVideo(url){
  if(typeof url!=="string"||url.length>160)return false
  return /^https:\/\/(?:(?:www\.)?youtube\.com\/watch\?v=[\w-]{11}|youtu\.be\/[\w-]{11}|rutube\.ru\/video\/[a-fA-F0-9]{32}\/?|(?:vkvideo\.ru|vk\.com)\/video-?\d{1,15}_\d{1,15})$/.test(url)
}
export function listingFields(a, old = {}) {
  const d = { ...old, ...a };
  const city = text(d.city, 60), phone = text(d.phone, 30).replace(/[ ()-]/g, "");
  if (!Number.isInteger(d.price) || d.price < 1 || d.price > 99999999 || !city ||
      (phone && !/^\+?[0-9]{10,15}$/.test(phone)) ||
      (d.condition && !conditions.includes(d.condition))) return null;
  if(d.videos!==undefined&&(!Array.isArray(d.videos)||d.videos.length>5||new Set(d.videos).size!==d.videos.length||!d.videos.every(productVideo)))return null;
  return { city, price: d.price, descr: text(d.descr, 1200), phone, condition: d.condition || "Б/у",...(d.videos?{videos:d.videos}:{}) };
}
export function photo(value) {
  return typeof value === "string" && value.length < 300000 &&
    /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(value) ? value : null;
}

// A review belongs to one completed transaction. No buyer contact details are public.
export async function profiles(all) {
  const rows = await all(`SELECT lots.seller, orders.state, reviews.body, reviews.stars, decisions.kind
    FROM orders JOIN lots ON lots.id=orders.lot
    LEFT JOIN decisions ON decisions.orderId=orders.id
    LEFT JOIN reviews ON reviews.orderId=orders.id ORDER BY reviews.created DESC`);
  const result = new Map();
  for (const row of rows) {
    const stats = result.get(row.seller) || { orders: 0, sales: 0, disputes: 0, swaps: 0, reviews: [], rating: null };
    stats.orders++;
    if (row.state === "done") stats.sales++;
    if (["dispute", "closed"].includes(row.state)) stats.disputes++;
    if (row.kind === "confirmed_swap") stats.swaps++;
    if (row.stars) stats.reviews.push({ stars: row.stars, body: row.body });
    result.set(row.seller, stats);
  }
  for (const stats of result.values()) {
    const n = stats.reviews.length;
    stats.rating = n ? stats.reviews.reduce((s, r) => s + r.stars, 0) / n : null;
    stats.disputePercent = Math.round(100 * stats.disputes / stats.orders);
  }
  return result;
}
