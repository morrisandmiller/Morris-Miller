import type { Product } from "../types";

export function getProductShareUrl(product: Product): string {
  const url = new URL(`/${product.category}`, window.location.origin);
  url.searchParams.set("product", product.slug);
  return url.toString();
}

export async function shareProduct(product: Product): Promise<"shared" | "copied" | "cancelled"> {
  const url = getProductShareUrl(product);
  const shareData = { title: product.title, text: `Check out ${product.title} at Morris & Miller`, url };

  if (navigator.share) {
    try {
      await navigator.share(shareData);
      return "shared";
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return "cancelled";
    }
  }

  try {
    await navigator.clipboard.writeText(url);
    return "copied";
  } catch {
    const input = document.createElement("textarea");
    input.value = url;
    input.setAttribute("readonly", "");
    input.style.position = "fixed";
    input.style.opacity = "0";
    document.body.appendChild(input);
    input.select();
    const copied = document.execCommand("copy");
    input.remove();
    return copied ? "copied" : "cancelled";
  }
}
