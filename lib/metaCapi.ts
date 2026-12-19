import crypto from "crypto";

export type MetaOrderEventName =
  | "Purchase"
  | "OrderCancelled"
  | "OrderReturned"
  | "OrderDelivered";

export interface RawOrderItem {
  id?: string;
  productId?: string;
  quantity?: number;
  price?: number;
  item_price?: number;
}

const sha256 = (val?: string | null) => {
  if (!val) return undefined;
  const cleaned = val.trim().toLowerCase();
  if (!cleaned || cleaned === "n/a" || cleaned === "na" || cleaned === "null") {
    return undefined;
  }
  return crypto.createHash("sha256").update(cleaned).digest("hex");
};

const normalizeBdPhone = (phone?: string | null) => {
  if (!phone) return undefined;
  const digits = phone.replace(/\D/g, "");
  if (!digits) return undefined;
  return digits.startsWith("880") ? digits : `880${digits.replace(/^0+/, "")}`;
};

export async function sendMetaEvent({
  eventName,
  orderId,
  value,
  phone,
  email,
  items = [],
  fbp,
  fbc,
  ip,
  userAgent,
}: {
  eventName: MetaOrderEventName;
  orderId: string;
  value: number;
  phone?: string | null;
  email?: string | null;
  items?: RawOrderItem[];
  fbp?: string | null;
  fbc?: string | null;
  ip?: string | null;
  userAgent?: string | null;
}) {
  const pixelId = process.env.META_PIXEL_ID?.trim();
  const token = process.env.META_ACCESS_TOKEN?.trim();
  const testCode = process.env.META_TEST_EVENT_CODE?.trim();

  if (!pixelId || !token) {
    console.error("[Meta CAPI] Missing META_PIXEL_ID or META_ACCESS_TOKEN", {
      hasPixelId: Boolean(pixelId),
      hasToken: Boolean(token),
    });
    return false;
  }

  const hashedPhone = sha256(normalizeBdPhone(phone));
  const hashedEmail = sha256(email);

  const normalizedItems = items
    .map((item) => ({
      id: String(item.productId || item.id || ""),
      quantity: Number(item.quantity || 1),
      item_price: Number(item.item_price ?? item.price ?? 0),
    }))
    .filter((item) => item.id.length > 0);

  const payload = {
    data: [
      {
        event_name: eventName,
        event_time: Math.floor(Date.now() / 1000),
        event_id: `${eventName}_${orderId}`,
        action_source: "website",
        user_data: {
          ...(hashedPhone ? { ph: [hashedPhone] } : {}),
          ...(hashedEmail ? { em: [hashedEmail] } : {}),
          ...(fbp ? { fbp } : {}),
          ...(fbc ? { fbc } : {}),
          ...(ip ? { client_ip_address: ip } : {}),
          ...(userAgent ? { client_user_agent: userAgent } : {}),
        },
        custom_data: {
          currency: "BDT",
          value: Number(value) || 0,
          order_id: orderId,
          content_type: "product",
          content_ids: normalizedItems.map((i) => i.id),
          contents: normalizedItems,
          num_items: normalizedItems.reduce((sum, i) => sum + i.quantity, 0),
        },
      },
    ],
    ...(testCode ? { test_event_code: testCode } : {}),
  };

  console.log("[Meta CAPI] Sending:", {
    eventName,
    orderId,
    pixelId,
    hasTestCode: Boolean(testCode),
    testCode: testCode || null,
  });

  try {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${pixelId}/events?access_token=${encodeURIComponent(token)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }
    );

    const bodyText = await res.text();

    if (!res.ok) {
      console.error("[Meta CAPI] Failed:", res.status, bodyText);
      return false;
    }

    console.log("[Meta CAPI] Success:", res.status, bodyText);
    return true;
  } catch (err) {
    console.error("[Meta CAPI] Network error:", err);
    return false;
  }
}