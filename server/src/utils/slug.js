export function slugify(text) {
  return String(text).toLowerCase().normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/[\s_]+/g, "-").replace(/-+/g, "-").slice(0, 40) || "workspace";
}
export async function uniqueSlug(base, exists) {
  let slug = slugify(base);
  let n = 1;
  while (await exists(slug)) { n += 1; slug = `${slugify(base)}-${n}`; }
  return slug;
}
