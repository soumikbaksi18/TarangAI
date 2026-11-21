import { imageUrl } from "@/lib/api";
import { productPhoto } from "@/lib/productPhotos";

/** Product picture: the built-in shelf photo, else the merchant's own photo, else the emoji. */
export function ProductThumb({
  sku,
  image,
  emoji,
  size = 52,
  dim = false,
}: {
  sku?: string;
  image?: string;
  emoji?: string;
  size?: number;
  dim?: boolean;
}) {
  const src = (sku ? productPhoto(sku) : null) ?? imageUrl(image);
  return (
    <span
      className="relative grid shrink-0 place-items-center overflow-hidden rounded-2xl bg-surface-2"
      style={{ width: size, height: size }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- user photos from the backend or Open Food Facts
        <img src={src} alt="" className={`size-full object-cover ${dim ? "opacity-45 grayscale" : ""}`} loading="lazy" />
      ) : (
        <span style={{ fontSize: size * 0.5 }} className={dim ? "opacity-50 grayscale" : ""}>
          {emoji || "📦"}
        </span>
      )}
    </span>
  );
}
