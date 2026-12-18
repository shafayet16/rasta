import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { sendMetaEvent, MetaOrderEventName } from "@/lib/metaCapi";

const STATUS_TO_META: Record<
  string,
  {
    eventName: MetaOrderEventName;
    sentCol:
      | "meta_purchase_sent_at"
      | "meta_cancelled_sent_at"
      | "meta_returned_sent_at"
      | "meta_delivered_sent_at";
  }
> = {
  confirmed: { eventName: "Purchase", sentCol: "meta_purchase_sent_at" },
  cancelled: { eventName: "OrderCancelled", sentCol: "meta_cancelled_sent_at" },
  returned: { eventName: "OrderReturned", sentCol: "meta_returned_sent_at" },
  refunded: { eventName: "OrderReturned", sentCol: "meta_returned_sent_at" },
  delivered: { eventName: "OrderDelivered", sentCol: "meta_delivered_sent_at" },
};

export async function PATCH(
  req: Request,
  context: { params: { id: string } | Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await context.params;
    const id = resolvedParams.id;
    const sql = neon(process.env.DATABASE_URL!);
    const { status } = await req.json();

    if (!status) {
      return NextResponse.json({ error: "Status required" }, { status: 400 });
    }

    const normalizedStatus = String(status).trim().toLowerCase();

    const rows = await sql`SELECT * FROM orders WHERE id = ${id} LIMIT 1`;
    const order = rows[0];
    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    await sql`UPDATE orders SET status = ${normalizedStatus} WHERE id = ${id}`;

    const metaConfig = STATUS_TO_META[normalizedStatus];
    if (metaConfig && !order[metaConfig.sentCol]) {
      const items =
        typeof order.items === "string" ? JSON.parse(order.items) : order.items || [];

      const sent = await sendMetaEvent({
        eventName: metaConfig.eventName,
        orderId: String(order.id),
        value: Number(order.total ?? order.subtotal ?? 0),
        phone: order.phone,
        email: order.email,
        items,
        fbp: order.fbp,
        fbc: order.fbc,
        ip: order.client_ip,
        userAgent: order.user_agent,
      });

      if (sent) {
        if (metaConfig.sentCol === "meta_purchase_sent_at") {
          await sql`UPDATE orders SET meta_purchase_sent_at = NOW() WHERE id = ${id}`;
        } else if (metaConfig.sentCol === "meta_cancelled_sent_at") {
          await sql`UPDATE orders SET meta_cancelled_sent_at = NOW() WHERE id = ${id}`;
        } else if (metaConfig.sentCol === "meta_returned_sent_at") {
          await sql`UPDATE orders SET meta_returned_sent_at = NOW() WHERE id = ${id}`;
        } else if (metaConfig.sentCol === "meta_delivered_sent_at") {
          await sql`UPDATE orders SET meta_delivered_sent_at = NOW() WHERE id = ${id}`;
        }
      }
    }

    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("PATCH /api/orders/[id] error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to update status." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: Request,
  context: { params: { id: string } | Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await context.params;
    const id = resolvedParams.id;
    const sql = neon(process.env.DATABASE_URL!);

    await sql`DELETE FROM orders WHERE id = ${id}`;
    return NextResponse.json({ success: true });
  } catch (err: any) {
    console.error("DELETE /api/orders/[id] error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to delete order." },
      { status: 500 }
    );
  }
}