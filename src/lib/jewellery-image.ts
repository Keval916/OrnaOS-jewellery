/**
 * Matches a product's name or category to its realistic studio photo asset in /public/jewellery/.
 * Never overrides a product's real uploaded photo — only used when images[0] is missing.
 */
export function getDefaultJewelleryImage(name?: string | null, category?: string | null): string {
  const text = `${name || ""} ${category || ""}`.toLowerCase();
  if (/mangalsutra|મંગળસૂત્ર|मंगलसूत्र/.test(text)) return "/jewellery/mangalsutra.jpg";
  if (/earring|jhumka|jhumki|stud|bali|tops|બુટ્ટી|ઝુમકા|झुमका/.test(text)) return "/jewellery/earring.jpg";
  if (/bangle|kada|patla|bracelet|lucky|બંગડી|કડું|પાટલા|ब्रेसलेट|चूड़ी/.test(text)) return "/jewellery/bangle.jpg";
  if (/necklace|choker|haar|haram|bridal\s*set|હાર|નેકલેસ|हार|नेकलेस/.test(text)) return "/jewellery/necklace.jpg";
  if (/pendant|locket|પેન્ડન્ટ|લોકેટ|पेंडेंट/.test(text)) return "/jewellery/pendant.jpg";
  if (/chain|ચેન|चेन/.test(text)) return "/jewellery/chain.jpg";
  if (/coin|sikka|bar|bullion|સિક્કો|सिक्का/.test(text)) return "/jewellery/coin.jpg";
  return "/jewellery/ring.jpg";
}

export function resolveProductImage(
  uploadedPath: string | null | undefined,
  name?: string | null,
  category?: string | null
): string {
  if (uploadedPath && uploadedPath.trim()) return uploadedPath;
  return getDefaultJewelleryImage(name, category);
}
