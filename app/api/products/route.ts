import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { getCachedProducts } from "@/lib/products";
import { sql } from "@/lib/db";

// 1. GET ALL PRODUCTS (Cached via unstable_cache)
export async function GET() {
  try {
    const products = await getCachedProducts();
    return NextResponse.json(products, { status: 200 });
  } catch (error: any) {
    console.error("Fetch products error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to fetch products" },
      { status: 500 }
    );
  }
}

// 2. CREATE NEW PRODUCT (Used by admin form + invalidates "products" cache)
export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);

    if (!body) {
      return NextResponse.json({ error: "Invalid JSON body provided" }, { status: 400 });
    }

    const { name, price, compare_at_price, description, sizes, images } = body;

    if (!name || !price || !images || !Array.isArray(images) || images.length === 0) {
      return NextResponse.json(
        { error: "Name, price, and at least one image are required." },
        { status: 400 }
      );
    }

    const numericPrice = parseFloat(price);
    if (isNaN(numericPrice)) {
      return NextResponse.json({ error: "Invalid numeric price" }, { status: 400 });
    }

    let numericCompareAtPrice: number | null = null;
    if (
      compare_at_price !== undefined &&
      compare_at_price !== null &&
      String(compare_at_price).trim() !== ""
    ) {
      const parsed = parseFloat(String(compare_at_price));
      if (isNaN(parsed)) {
        return NextResponse.json({ error: "Invalid compare-at price" }, { status: 400 });
      }
      numericCompareAtPrice = parsed;
    }

    const priceFormatted = `৳ ${numericPrice.toLocaleString("en-US", { minimumFractionDigits: 2 })}`;
    const baseSlug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)+/g, "");
    const slug = `${baseSlug}-${Date.now()}`;

    const finalSizes: string[] =
      Array.isArray(sizes) && sizes.length > 0 ? sizes : ["S", "M", "L", "XL"];
    const finalImages: string[] = images;

    const newProduct = await sql`
      INSERT INTO products (
        name,
        slug,
        price,
        compare_at_price,
        price_formatted,
        images,
        description,
        sizes,
        in_stock
      )
      VALUES (
        ${name},
        ${slug},
        ${numericPrice},
        ${numericCompareAtPrice},
        ${priceFormatted},
        ${finalImages},
        ${description || ""},
        ${finalSizes},
        true
      )
      RETURNING *;
    `;

    revalidateTag("products", { expire: 0 });

    return NextResponse.json({ success: true, product: newProduct[0] }, { status: 201 });
  } catch (error: any) {
    console.error("Neon DB Insert Error:", error);
    return NextResponse.json(
      { error: error?.detail || error?.message || "Database insert error" },
      { status: 500 }
    );
  }
}