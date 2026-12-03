"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useEffect, use, useRef } from "react";
import { useCart } from "../../context/CartContext";
import { ProductDetailSkeleton } from "../../components/Loaders";
import { event as trackPixelEvent } from "@/lib/fpixel";
import { getPriceDisplay } from "@/lib/pricing";

interface Product {
  id: string;
  name: string;
  slug: string;
  price: number;
  compare_at_price?: number | null;
  price_formatted?: string;
  images: string[];
  description?: string;
  sizes?: string[];
  disabledSizes?: string[];
  disabled_sizes?: string[];
  in_stock?: boolean;
}

export default function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const router = useRouter();
  const resolvedParams = use(params);
  const productId = resolvedParams.id;

  const { addToCart } = useCart();

  const [product, setProduct] = useState<Product | null>(null);
  const [recommendations, setRecommendations] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  // Gallery & Interaction state
  const [currentImgIndex, setCurrentImgIndex] = useState(0);
  const [selectedSize, setSelectedSize] = useState<string>("");
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Size Guide Modal state
  const [showSizeGuide, setShowSizeGuide] = useState(false);

  // Accordion state
  const [openAccordion, setOpenAccordion] = useState<string | null>("description");

  // Pair It With state
  const [pairProduct, setPairProduct] = useState<Product | null>(null);

  useEffect(() => {
    async function fetchData() {
      try {
        setLoading(true);

        const res = await fetch(`/api/products/${productId}`);
        if (!res.ok) throw new Error("Product not found");
        const data: Product = await res.json();
        setProduct(data);

        // Track Meta Pixel: ViewContent
        trackPixelEvent("ViewContent", {
          content_name: data.name,
          content_ids: [data.id],
          content_type: "product",
          value: Number(data.price),
          currency: "BDT",
        });

        // Normalize crossed out / disabled sizes
        const disabled = data.disabledSizes || data.disabled_sizes || [];

        // Auto-select the first AVAILABLE size
        if (data.sizes && data.sizes.length > 0) {
          const firstAvailable = data.sizes.find((s) => !disabled.includes(s));
          setSelectedSize(firstAvailable || data.sizes[0] || "");
        }

        const allRes = await fetch("/api/products");
        if (allRes.ok) {
          const allData: Product[] = await allRes.json();
          const others = allData.filter((p) => p.id !== data.id && p.slug !== data.slug);
          setRecommendations(others);
          if (others.length > 0) {
            setPairProduct(others[0]);
          }
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    }

    fetchData();
  }, [productId]);

  const images = product?.images && product.images.length > 0 ? product.images : ["/placeholder.png"];
  const lastImage = images[images.length - 1];

  const isOutOfStock = product?.in_stock === false;

  // Extract crossed-out/disabled sizes normalized from API data
  const disabledSizes = product?.disabledSizes || product?.disabled_sizes || [];

  // Combine sizes to ensure crossed-out ones display correctly
  const allSizes = Array.from(new Set([...(product?.sizes || []), ...disabledSizes]));

  // Ultra-smooth scroll index tracker
  const handleScroll = () => {
    if (!scrollContainerRef.current) return;
    const container = scrollContainerRef.current;
    const width = container.offsetWidth;
    if (width > 0) {
      const scrollPosition = container.scrollLeft;
      const newIndex = Math.round(scrollPosition / width);
      if (newIndex !== currentImgIndex && newIndex >= 0 && newIndex < images.length) {
        setCurrentImgIndex(newIndex);
      }
    }
  };

  const changeImage = (newIndex: number) => {
    setCurrentImgIndex(newIndex);
    if (scrollContainerRef.current) {
      const width = scrollContainerRef.current.offsetWidth;
      scrollContainerRef.current.scrollTo({
        left: width * newIndex,
        behavior: "smooth",
      });
    }
  };

  const handlePrevImage = () => {
    const nextIdx = currentImgIndex === 0 ? images.length - 1 : currentImgIndex - 1;
    changeImage(nextIdx);
  };

  const handleNextImage = () => {
    const nextIdx = currentImgIndex === images.length - 1 ? 0 : currentImgIndex + 1;
    changeImage(nextIdx);
  };

  const toggleAccordion = (key: string) => {
    setOpenAccordion(openAccordion === key ? null : key);
  };

  const handleAddToCart = () => {
    if (!product || isOutOfStock) return;

    // Track Meta Pixel: AddToCart
    trackPixelEvent("AddToCart", {
      content_name: product.name,
      content_ids: [product.id],
      content_type: "product",
      value: Number(product.price),
      currency: "BDT",
    });

    addToCart({
      productId: product.id,
      name: product.name,
      price: Number(product.price),
      image: images[0] || "/placeholder.png",
      size: selectedSize || (product.sizes?.[0] ?? "OS"),
      quantity: 1,
    });
  };

  const handleBuyNow = () => {
    if (!product || isOutOfStock) return;

    // Track Meta Pixel: InitiateCheckout
    trackPixelEvent("InitiateCheckout", {
      content_name: product.name,
      content_ids: [product.id],
      content_type: "product",
      value: Number(product.price),
      currency: "BDT",
    });

    const directCheckoutItem = {
      productId: product.id,
      name: product.name,
      price: Number(product.price),
      image: images[0] || "/placeholder.png",
      size: selectedSize || (product.sizes?.[0] ?? "OS"),
      quantity: 1,
    };

    localStorage.setItem("direct_checkout", JSON.stringify(directCheckoutItem));
    router.push(`/checkout?direct=true&product=${product.id}&size=${encodeURIComponent(selectedSize || "OS")}`);
  };

  const handlePairAddToCart = () => {
    if (!product || !pairProduct || isOutOfStock) return;

    const bundleValue = Number(product.price) + Number(pairProduct.price);

    // Track Meta Pixel: AddToCart (Lookbook Bundle)
    trackPixelEvent("AddToCart", {
      content_name: `${product.name} + ${pairProduct.name}`,
      content_ids: [product.id, pairProduct.id],
      content_type: "product",
      value: bundleValue,
      currency: "BDT",
    });

    addToCart({
      productId: product.id,
      name: product.name,
      price: Number(product.price),
      image: images[0] || "/placeholder.png",
      size: selectedSize || (product.sizes?.[0] ?? "OS"),
      quantity: 1,
    });
    addToCart({
      productId: pairProduct.id,
      name: pairProduct.name,
      price: Number(pairProduct.price),
      image: pairProduct.images?.[0] || "/placeholder.png",
      size: pairProduct.sizes?.[0] ?? "OS",
      quantity: 1,
    });
  };

  if (!loading && !product) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-white text-black">
        <p className="text-[11px] tracking-[0.25em] uppercase text-black/60">
          PRODUCT NOT FOUND
        </p>
        <Link
          href="/shop"
          className="mt-6 border border-black/80 px-8 py-3 text-[10px] tracking-[0.25em] uppercase transition-all duration-300 hover:bg-black hover:text-white"
        >
          BACK TO SHOP
        </Link>
      </div>
    );
  }

  const priceInfo = product
    ? getPriceDisplay(product.price, product.compare_at_price)
    : null;

  const pairPriceInfo = pairProduct
    ? getPriceDisplay(pairProduct.price, pairProduct.compare_at_price)
    : null;

  const descriptionBullets = product?.description
    ? product.description
        .split("\n")
        .map((line) => line.replace(/^[•\-\*]\s*/, "").trim())
        .filter((line) => line.length > 0)
    : [];

  return (
    <div className="relative min-h-screen bg-white text-black selection:bg-black selection:text-white">
      {/* 1. SKELETON OVERLAY WITH DISSOLVE FADE-OUT */}
      <div
        className={`transition-opacity duration-700 ease-in-out ${
          loading
            ? "opacity-100 pointer-events-auto"
            : "opacity-0 pointer-events-none absolute inset-0 z-0"
        }`}
      >
        <ProductDetailSkeleton />
      </div>

      {/* 2. REAL CONTENT WITH FADE-IN */}
      <div
        className={`transition-opacity duration-700 ease-in-out ${
          loading ? "opacity-0 pointer-events-none" : "opacity-100 pointer-events-auto"
        }`}
      >
        {product && priceInfo && (
          <>
            <main className="mx-auto max-w-[1600px] px-6 pt-28 pb-24 sm:px-12">
              <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-16">
                {/* LEFT: GALLERY & CENTERED CAROUSEL */}
                <div className="flex flex-col items-center lg:col-span-7 w-full min-w-0">
                  <div className="group relative w-full max-w-[440px] sm:max-w-[650px]">
                    {isOutOfStock && (
                      <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/40 backdrop-blur-[2px]">
                        <span className="bg-black px-4 py-2 text-[10px] font-medium tracking-[0.3em] uppercase text-white shadow-md">
                          OUT OF STOCK
                        </span>
                      </div>
                    )}

                    {/* Smooth centered horizontal slider with compact mobile height */}
                    <div
                      ref={scrollContainerRef}
                      onScroll={handleScroll}
                      className="flex aspect-square sm:aspect-[4/5] w-full overflow-x-auto snap-x snap-mandatory snap-always touch-pan-x bg-transparent [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
                      style={{ WebkitOverflowScrolling: "touch" }}
                    >
                      {images.map((img, idx) => (
                        <div
                          key={idx}
                          className="relative flex h-full w-full shrink-0 snap-center snap-stop-always items-center justify-center select-none"
                        >
                          <div className="relative flex h-full w-full items-center justify-center scale-90 sm:scale-100 transition-transform duration-300">
                            <Image
                              src={img}
                              alt={`${product.name} image ${idx + 1}`}
                              fill
                              priority={idx === 0}
                              sizes="(max-width: 1024px) 100vw, 650px"
                              className={`object-contain object-center mix-blend-multiply transition-transform duration-500 ease-out group-hover:scale-[1.02] ${
                                isOutOfStock ? "opacity-60" : ""
                              }`}
                            />
                          </div>
                        </div>
                      ))}
                    </div>

                    {images.length > 1 && (
                      <div className="absolute top-4 right-4 text-[9px] font-mono tracking-[0.2em] text-black/40 bg-white/50 backdrop-blur-sm px-2 py-1 rounded z-10 pointer-events-none">
                        {String(currentImgIndex + 1).padStart(2, "0")} / {String(images.length).padStart(2, "0")}
                      </div>
                    )}

                    {images.length > 1 && (
                      <div className="hidden lg:block">
                        <button
                          type="button"
                          onClick={handlePrevImage}
                          className="absolute left-4 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-white/80 backdrop-blur-md text-black/70 opacity-0 group-hover:opacity-100 hover:bg-black hover:text-white transition-all duration-300 shadow-sm z-10 cursor-pointer"
                          aria-label="Previous image"
                        >
                          <svg className="h-4 w-4 stroke-current" fill="none" viewBox="0 0 24 24" strokeWidth="1.2">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
                          </svg>
                        </button>
                        <button
                          type="button"
                          onClick={handleNextImage}
                          className="absolute right-4 top-1/2 -translate-y-1/2 flex h-10 w-10 items-center justify-center rounded-full bg-white/80 backdrop-blur-md text-black/70 opacity-0 group-hover:opacity-100 hover:bg-black hover:text-white transition-all duration-300 shadow-sm z-10 cursor-pointer"
                          aria-label="Next image"
                        >
                          <svg className="h-4 w-4 stroke-current" fill="none" viewBox="0 0 24 24" strokeWidth="1.2">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                          </svg>
                        </button>
                      </div>
                    )}
                  </div>

                  {images.length > 1 && (
                    <div className="mt-6 flex justify-center gap-3 overflow-x-auto p-1 max-w-full">
                      {images.map((img, idx) => {
                        const isActive = currentImgIndex === idx;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => changeImage(idx)}
                            className={`group relative aspect-square h-14 w-14 sm:h-18 sm:w-18 shrink-0 bg-transparent transition-all duration-200 cursor-pointer ${
                              isActive
                                ? "border-2 border-black opacity-100"
                                : "border border-black/10 opacity-50 hover:opacity-100"
                            }`}
                          >
                            <div className="relative h-full w-full p-1.5">
                              <Image
                                src={img}
                                alt={`Thumbnail ${idx + 1}`}
                                fill
                                className="object-contain mix-blend-multiply"
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* RIGHT: PRODUCT DETAILS */}
                <div className="flex flex-col max-w-md lg:col-span-5 lg:pt-4">
                  <h1 className="text-[13px] font-medium tracking-[0.25em] uppercase text-black">
                    {product.name}
                  </h1>

                  {/* PRICE + COMPARE-AT DISCOUNT DISPLAY */}
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-[12px] tracking-wider">
                    {priceInfo.hasDiscount && priceInfo.originalFormatted && (
                      <span className="text-black/40 line-through">
                        {priceInfo.originalFormatted}
                      </span>
                    )}
                    <span className="font-medium text-black">
                      {priceInfo.currentFormatted}
                    </span>
                    {priceInfo.hasDiscount && (
                      <span className="border border-black/20 px-2 py-0.5 text-[9px] font-medium tracking-[0.2em] uppercase text-black/70">
                        -{priceInfo.discountPercent}%
                      </span>
                    )}
                  </div>

                  {/* SIZE SELECTOR WITH HIGH-END DIAGONAL SLASH FOR CROSSED-OUT SIZES */}
                  {allSizes.length > 0 && (
                    <div className="mt-10 border-t border-black/10 pt-8">
                      <div className="flex items-center justify-between text-[10px] font-medium tracking-[0.2em] uppercase">
                        <span>SELECT SIZE</span>
                        <button
                          type="button"
                          onClick={() => setShowSizeGuide(true)}
                          className="text-black/50 underline underline-offset-4 hover:text-black transition-colors cursor-pointer"
                        >
                          SIZE GUIDE
                        </button>
                      </div>

                      <div className="mt-5 flex gap-3 text-[11px] font-medium tracking-wider uppercase flex-wrap">
                        {allSizes.map((size) => {
                          const isDisabled = disabledSizes.includes(size);
                          const isSelected = selectedSize === size && !isDisabled;

                          return (
                            <button
                              key={size}
                              type="button"
                              disabled={isDisabled || isOutOfStock}
                              onClick={() => setSelectedSize(size)}
                              className={`relative flex h-10 w-12 items-center justify-center border text-[10px] transition-all duration-300 ${
                                isDisabled
                                  ? "border-black/10 bg-transparent text-black/30 cursor-not-allowed select-none overflow-hidden after:absolute after:h-[1px] after:w-[150%] after:rotate-[-35deg] after:bg-black/30"
                                  : isSelected
                                  ? "border-black bg-black text-white cursor-pointer"
                                  : "border-black/20 bg-transparent text-black/80 hover:border-black hover:text-black cursor-pointer"
                              }`}
                            >
                              {size}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* ACTION BUTTONS */}
                  <div className="mt-8 flex flex-col gap-3">
                    <button
                      type="button"
                      disabled={isOutOfStock}
                      onClick={handleBuyNow}
                      className={`group relative flex w-full items-center justify-center gap-3 overflow-hidden border py-4 text-[10px] font-medium tracking-[0.3em] uppercase transition-all duration-300 ${
                        isOutOfStock
                          ? "border-black/20 bg-black/10 text-black/40 cursor-not-allowed"
                          : "border-black bg-black text-white hover:bg-black/80 cursor-pointer"
                      }`}
                    >
                      <span>{isOutOfStock ? "OUT OF STOCK" : "CHECKOUT"}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isOutOfStock}
                      onClick={handleAddToCart}
                      className={`group relative flex w-full items-center justify-center gap-3 overflow-hidden border py-4 text-[10px] font-medium tracking-[0.3em] uppercase transition-all duration-300 ${
                        isOutOfStock
                          ? "border-black/20 bg-black/10 text-black/40 cursor-not-allowed"
                          : "border-black/30 bg-transparent text-black hover:border-black cursor-pointer"
                      }`}
                    >
                      {!isOutOfStock && (
                        <svg className="h-4 w-4 fill-current transition-transform duration-300 group-hover:scale-110" viewBox="0 0 24 24">
                          <path d="M7 18c-1.1 0-1.99.9-1.99 2S5.9 22 7 22s2-.9 2-2-.9-2-2-2zM1 2v2h2l3.6 7.59-1.35 2.45c-.16.28-.25.61-.25.96 0 1.1.9 2 2 2h12v-2H7.42c-.14 0-.25-.11-.25-.25l.03-.12.9-1.63h7.45c.75 0 1.41-.41 1.75-1.03l3.58-6.49c.08-.14.12-.31.12-.48 0-.55-.45-1-1-1H5.21l-.94-2H1zm16 16c-1.1 0-1.99.9-1.99 2s.89 2 1.99 2 2-.9 2-2-.9-2-2-2z" />
                        </svg>
                      )}
                      <span>{isOutOfStock ? "OUT OF STOCK" : "ADD TO CART"}</span>
                    </button>
                  </div>

                  {/* ACCORDION SECTIONS */}
                  <div className="mt-12 border-t border-black/10 text-[10px] tracking-[0.2em] uppercase">
                    <div className="border-b border-black/10">
                      <button
                        type="button"
                        onClick={() => toggleAccordion("description")}
                        className="flex w-full items-center justify-between py-5 text-left font-medium transition-colors hover:text-black/60 cursor-pointer"
                      >
                        <span>DESCRIPTION</span>
                        <span className="text-[14px] transition-transform duration-300">
                          {openAccordion === "description" ? "−" : "+"}
                        </span>
                      </button>
                      <div
                        className={`grid transition-all duration-300 ease-in-out ${
                          openAccordion === "description" ? "grid-rows-[1fr] opacity-100 pb-5" : "grid-rows-[0fr] opacity-0"
                        }`}
                      >
                        <div className="overflow-hidden text-[11px] leading-relaxed tracking-normal text-black/80 normal-case">
                          {descriptionBullets.length > 0 ? (
                            <ul className="flex flex-col gap-2.5">
                              {descriptionBullets.map((bullet, idx) => (
                                <li key={idx} className="flex items-start gap-3">
                                  <span className="text-black/30 font-mono select-none">—</span>
                                  <span>{bullet}</span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-black/40 italic">No description provided.</p>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="border-b border-black/10">
                      <button
                        type="button"
                        onClick={() => toggleAccordion("shipping")}
                        className="flex w-full items-center justify-between py-5 text-left font-medium transition-colors hover:text-black/60 cursor-pointer"
                      >
                        <span>SHIPPING & DELIVERY</span>
                        <span className="text-[14px] transition-transform duration-300">
                          {openAccordion === "shipping" ? "−" : "+"}
                        </span>
                      </button>
                      <div
                        className={`grid transition-all duration-300 ease-in-out ${
                          openAccordion === "shipping" ? "grid-rows-[1fr] opacity-100 pb-5" : "grid-rows-[0fr] opacity-0"
                        }`}
                      >
                        <div className="overflow-hidden text-[11px] leading-relaxed tracking-normal text-black/70 normal-case">
                          Standard delivery within 2-4 business days across Bangladesh. Cash on delivery available.
                        </div>
                      </div>
                    </div>

                    <div className="border-b border-black/10">
                      <button
                        type="button"
                        onClick={() => toggleAccordion("return")}
                        className="flex w-full items-center justify-between py-5 text-left font-medium transition-colors hover:text-black/60 cursor-pointer"
                      >
                        <span>EXCHANGES</span>
                        <span className="text-[14px] transition-transform duration-300">
                          {openAccordion === "return" ? "−" : "+"}
                        </span>
                      </button>
                      <div
                        className={`grid transition-all duration-300 ease-in-out ${
                          openAccordion === "return" ? "grid-rows-[1fr] opacity-100 pb-5" : "grid-rows-[0fr] opacity-0"
                        }`}
                      >
                        <div className="overflow-hidden text-[11px] leading-relaxed tracking-normal text-black/70 normal-case">
                          Exchanges allowed within 2-3 days of delivery for unworn items in original packaging.
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* LOOKBOOK BUNDLE */}
              {pairProduct && pairPriceInfo && (
                <section className="mt-32 border-t border-black/10 pt-20">
                  <h2 className="text-[10px] font-medium tracking-[0.3em] uppercase text-black/50">
                    PAIR IT WITH
                  </h2>

                  <div className="mt-12 flex flex-col items-center justify-between gap-12 lg:flex-row lg:items-end">
                    <div className="flex flex-col items-center gap-6 sm:flex-row sm:gap-10">
                      <div className="flex flex-col">
                        <div className="relative aspect-[3/4] w-44 sm:w-56 bg-transparent">
                          <Image src={images[0]} alt={product.name} fill className="object-contain mix-blend-multiply" />
                        </div>
                        <div className="mt-4 flex items-center justify-between gap-2 text-[10px] tracking-wider uppercase">
                          <span className="truncate max-w-[120px]">{product.name}</span>
                          <span className="text-black/40">{selectedSize}</span>
                          <span>{priceInfo.currentFormatted}</span>
                        </div>
                      </div>

                      <span className="text-[20px] font-light text-black/30">+</span>

                      <div className="flex flex-col">
                        <div className="relative aspect-[3/4] w-44 sm:w-56 bg-transparent">
                          <Image
                            src={pairProduct.images?.[0] || "/placeholder.png"}
                            alt={pairProduct.name}
                            fill
                            className="object-contain mix-blend-multiply"
                          />
                        </div>
                        <div className="mt-4 flex items-center justify-between gap-2 text-[10px] tracking-wider uppercase">
                          <span className="truncate max-w-[120px]">{pairProduct.name}</span>
                          <span>{pairPriceInfo.currentFormatted}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-col items-center lg:items-end">
                      <div className="text-[11px] font-medium tracking-[0.25em] uppercase">
                        BUNDLE TOTAL:{" "}
                        <span className="text-black font-semibold">
                          ৳ {(Number(product.price) + Number(pairProduct.price)).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={isOutOfStock}
                        onClick={handlePairAddToCart}
                        className={`mt-5 border px-10 py-3.5 text-[10px] font-medium tracking-[0.3em] uppercase transition-all duration-300 ${
                          isOutOfStock
                            ? "border-black/20 bg-black/10 text-black/40 cursor-not-allowed"
                            : "border-black bg-transparent text-black hover:bg-black hover:text-white cursor-pointer"
                        }`}
                      >
                        {isOutOfStock ? "ITEM OUT OF STOCK" : "ADD LOOK TO CART"}
                      </button>
                    </div>
                  </div>
                </section>
              )}

              {/* YOU MAY ALSO LIKE */}
              {recommendations.length > 0 && (
                <section className="mt-32 border-t border-black/10 pt-20">
                  <h2 className="text-[10px] font-medium tracking-[0.3em] uppercase text-black/50">
                    YOU MAY ALSO LIKE
                  </h2>

                  <div className="mt-12 grid grid-cols-2 gap-x-6 gap-y-12 sm:grid-cols-4">
                    {recommendations.slice(0, 4).map((rec) => {
                      const recImg = rec.images?.[0] || "/placeholder.png";
                      const recPriceInfo = getPriceDisplay(rec.price, rec.compare_at_price);

                      return (
                        <article key={rec.id} className="group flex flex-col">
                          <Link href={`/product/${rec.slug || rec.id}`}>
                            <div className="relative aspect-[3/4] w-full overflow-hidden bg-transparent">
                              <Image
                                src={recImg}
                                alt={rec.name}
                                fill
                                sizes="(max-width: 640px) 50vw, 25vw"
                                className="object-contain mix-blend-multiply transition-transform duration-700 ease-out group-hover:scale-105"
                              />
                            </div>
                          </Link>

                          <div className="mt-4 flex items-start justify-between text-[10px] font-medium tracking-wider uppercase">
                            <h2>
                              <Link href={`/product/${rec.slug || rec.id}`} className="hover:opacity-50 transition-opacity">
                                + {rec.name}
                              </Link>
                            </h2>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px]">
                            {recPriceInfo.hasDiscount && recPriceInfo.originalFormatted && (
                              <span className="text-black/35 line-through">
                                {recPriceInfo.originalFormatted}
                              </span>
                            )}
                            <span className={recPriceInfo.hasDiscount ? "font-medium text-black" : "text-black/50"}>
                              {recPriceInfo.currentFormatted}
                            </span>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              )}
            </main>

            {/* SIZE GUIDE MODAL */}
            {showSizeGuide && (
              <div
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
                onClick={() => setShowSizeGuide(false)}
              >
                <div
                  className="relative w-full max-w-2xl bg-white p-6 sm:p-8"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between border-b border-black/10 pb-4 mb-6">
                    <span className="text-[10px] font-medium tracking-[0.25em] uppercase text-black">
                      SIZE GUIDE — {product.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowSizeGuide(false)}
                      className="text-[12px] font-medium tracking-[0.2em] uppercase text-black/60 hover:text-black transition-colors cursor-pointer"
                    >
                      CLOSE ✕
                    </button>
                  </div>

                  <div className="relative aspect-[4/5] w-full bg-transparent">
                    <Image
                      src={lastImage}
                      alt={`${product.name} Size Guide`}
                      fill
                      className="object-contain mix-blend-multiply"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* FLOATING STICKY BOTTOM BAR */}
            <div className="fixed bottom-0 left-0 right-0 z-40 flex items-center justify-between border-t border-black/10 bg-white/90 px-4 py-3 backdrop-blur-md sm:px-12 transition-all">
              <div className="flex items-center gap-3 sm:gap-4 min-w-0 mr-3">
                <div className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden bg-transparent">
                  <Image
                    src={images[currentImgIndex] || images[0]}
                    alt={product.name}
                    fill
                    className="object-contain object-center mix-blend-multiply"
                  />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[10px] font-medium tracking-widest uppercase text-black">
                    {product.name}
                  </p>
                  <div className="flex items-center gap-2 text-[10px] tracking-wider">
                    {priceInfo.hasDiscount && priceInfo.originalFormatted && (
                      <span className="text-black/40 line-through">
                        {priceInfo.originalFormatted}
                      </span>
                    )}
                    <span className="font-medium text-black/70">
                      {priceInfo.currentFormatted}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={isOutOfStock}
                onClick={handleBuyNow}
                className={`shrink-0 border px-6 py-2.5 text-[10px] font-medium tracking-[0.25em] uppercase transition-all duration-300 ${
                  isOutOfStock
                    ? "border-black/20 bg-black/10 text-black/40 cursor-not-allowed"
                    : "border-black bg-black text-white hover:bg-black/80 cursor-pointer"
                }`}
              >
                {isOutOfStock ? "OUT OF STOCK" : "CHECKOUT"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}