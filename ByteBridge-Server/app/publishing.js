// Device signals are a UI policy. They never substitute for checking ownership
// and the diagnostic report when publishing.
export function mobileAgent(ua, mobileHint) {
  return mobileHint === "?1" || /Android|iPhone|iPad|iPod|Mobile|IEMobile|Opera Mini/i.test(ua || "");
}
export const desktopOnly = "Для размещения объявления откройте ByteBridge на компьютере с Windows.";
export const publishing = action => action === "create" || action === "publish";
export const mobileLayout = "(max-width: 760px), (pointer: coarse) and (hover: none)";
export function canPost() {
  return typeof window !== "undefined" && !mobileAgent(navigator.userAgent, navigator.userAgentData?.mobile ? "?1" : "")
    && !(navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
    && !matchMedia(mobileLayout).matches;
}
export function observeLayout(refresh) {
  const layout = matchMedia(mobileLayout);
  layout.addEventListener("change", refresh);
  return () => layout.removeEventListener("change", refresh);
}
