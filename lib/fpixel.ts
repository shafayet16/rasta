const STANDARD_EVENTS = new Set([
  "PageView",
  "ViewContent",
  "Search",
  "AddToCart",
  "AddToWishlist",
  "InitiateCheckout",
  "AddPaymentInfo",
  "Purchase",
  "Lead",
  "CompleteRegistration",
]);

export const event = (
  name: string,
  options: Record<string, any> = {},
  eventId?: string
) => {
  if (typeof window !== "undefined" && (window as any).fbq) {
    const resolvedEventId =
      eventId || `evt_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const method = STANDARD_EVENTS.has(name) ? "track" : "trackCustom";

    (window as any).fbq(method, name, options, { eventID: resolvedEventId });
  }
};