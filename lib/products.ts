import { unstable_cache } from "next/cache";
import { sql } from "@/lib/db";

export interface Product {
  id: string;
  created_at: string;
  name: string;
  slug: string;
  price: number;
  price_formatted: string;
  images: string[];
  description: string;
  in_stock: boolean;
  sizes: string[];
  disabled_sizes: string[];
  compare_at_price: number | null;
}

export const getCachedProducts = unstable_cache(
  async (): Promise<Product[]> => {
    const rows = await sql`
      SELECT
        id,
        created_at,
        name,
        slug,
        price,
        price_formatted,
        images,
        description,
        in_stock,
        sizes,
        disabled_sizes,
        compare_at_price
      FROM products
      ORDER BY created_at DESC
    `;
    return rows as Product[];
  },
  ["products-all"],
  {
    tags: ["products"],
    revalidate: 3600,
  }
);

const queryProductByIdOrSlug = unstable_cache(
  async (idOrSlug: string): Promise<Product | null> => {
    const rows = await sql`
      SELECT
        id,
        created_at,
        name,
        slug,
        price,
        price_formatted,
        images,
        description,
        in_stock,
        sizes,
        disabled_sizes,
        compare_at_price
      FROM products
      WHERE id::text = ${idOrSlug} OR slug = ${idOrSlug}
      LIMIT 1
    `;
    return (rows[0] as Product) ?? null;
  },
  ["product-by-id-or-slug"],
  {
    tags: ["products"],
    revalidate: 3600,
  }
);

export async function getCachedProductById(idOrSlug: string): Promise<Product | null> {
  return queryProductByIdOrSlug(idOrSlug);
}