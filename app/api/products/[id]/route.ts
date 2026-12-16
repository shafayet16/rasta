import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { sql } from "@/lib/db";
import { getCachedProductById } from "@/lib/products";

// 1. DELETE PRODUCT (Invalidates "products" cache)
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    if (!id || id === "undefined") {
      return NextResponse.json({ error: "Product ID is required" }, { status: 400 });
    }

    const result = await sql`
      DELETE FROM products
      WHERE id::text = ${id} OR slug = ${id}
      RETURNING id;
    `;

    if (result.length === 0) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    revalidateTag("products", { expire: 0 });

    return NextResponse.json({ success: true, message: "Product deleted successfully" }, { status: 200 });
  } catch (error: any) {
    console.error("Delete product error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to delete product" },
      { status: 500 }
    );
  }
}

// 2. GET SINGLE PRODUCT (Cached via unstable_cache by ID, UUID, or Slug)
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    if (!id || id === "undefined") {
      return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
    }

    const product = await getCachedProductById(id);

    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    return NextResponse.json(product, { status: 200 });
  } catch (error: any) {
    console.error("Fetch single product error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to fetch product" },
      { status: 500 }
    );
  }
}

// 3. UPDATE PRODUCT (Invalidates "products" cache)
export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json().catch(() => null);

    if (!body) {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const {
      name,
      price,
      compare_at_price,
      compareAtPrice,
      description,
      inStock,
      sizes,
      disabledSizes,
      disabled_sizes,
      images,
    } = body;

    const finalDisabledSizes = disabledSizes || disabled_sizes || [];

    const numericPrice = parseFloat(price);
    if (isNaN(numericPrice)) {
      return NextResponse.json({ error: "Invalid numeric price" }, { status: 400 });
    }

    const rawCompareAt = compare_at_price !== undefined ? compare_at_price : compareAtPrice;
    let numericCompareAtPrice: number | null = null;
    if (
      rawCompareAt !== undefined &&
      rawCompareAt !== null &&
      String(rawCompareAt).trim() !== ""
    ) {
      const parsed = parseFloat(String(rawCompareAt));
      if (isNaN(parsed)) {
        return NextResponse.json({ error: "Invalid compare-at price" }, { status: 400 });
      }
      numericCompareAtPrice = parsed;
    }

    const priceFormatted = `৳ ${numericPrice.toLocaleString("en-US", { minimumFractionDigits: 2 })}`;

    const updatedProduct = await sql`
      UPDATE products
      SET 
        name = ${name},
        price = ${numericPrice},
        compare_at_price = ${numericCompareAtPrice},
        price_formatted = ${priceFormatted},
        description = ${description || ""},
        in_stock = ${inStock},
        sizes = ${sizes || []},
        disabled_sizes = ${finalDisabledSizes},
        images = ${images}
      WHERE id::text = ${id} OR slug = ${id}
      RETURNING *;
    `;

    if (updatedProduct.length === 0) {
      return NextResponse.json({ error: "Product not found for update" }, { status: 404 });
    }

    revalidateTag("products", { expire: 0 });

    return NextResponse.json({ success: true, product: updatedProduct[0] }, { status: 200 });
  } catch (error: any) {
    console.error("Update product error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to update product" },
      { status: 500 }
    );
  }
}