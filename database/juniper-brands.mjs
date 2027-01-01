import { readFile } from "node:fs/promises";
import sharp from "sharp";

// Prices are fictional INR amounts for this local test restaurant.
// Each spirit has a standard 30 ml price and an optional 60 ml price.
export const brands = {
  Beer: [
    ["Kingfisher Premium", "Lager", 249],
    ["Kingfisher Ultra", "Lager", 299],
    ["Budweiser Magnum", "Strong lager", 329],
    ["Heineken Original", "Lager", 349],
    ["Corona Extra", "Pale lager", 399],
  ],
  "Whisky & whiskey": [
    ["Johnnie Walker Black Label", "Blended Scotch", 409, 759],
    ["Chivas Regal 12", "Blended Scotch", 429, 799],
    ["Jack Daniel’s Old No. 7", "Tennessee whiskey", 389, 729],
    ["Jameson Irish Whiskey", "Irish whiskey", 349, 649],
    ["Glenfiddich 12", "Single malt Scotch", 549, 999],
  ],
  Vodka: [
    ["Absolut Original", "Classic vodka", 299, 549],
    ["Smirnoff No. 21", "Classic vodka", 229, 419],
    ["Grey Goose", "French vodka", 449, 829],
  ],
  Gin: [
    ["Bombay Sapphire", "London dry gin", 349, 649],
    ["Tanqueray London Dry", "London dry gin", 369, 679],
    ["Hendrick’s Gin", "Cucumber and rose notes", 469, 869],
  ],
  Rum: [
    ["Old Monk XXX", "Dark rum", 199, 369],
    ["Bacardí Carta Blanca", "White rum", 249, 459],
  ],
  Tequila: [
    ["Jose Cuervo Especial Gold", "Gold tequila", 349, 649],
    ["Patrón Silver", "Silver tequila", 549, 999],
  ],
};
export const serving = (kind, style) =>
  kind === "Beer"
    ? "330 ml bottle · " + style + " · Served chilled"
    : "30 ml pour · " + style + " · 60 ml available";

const sources = JSON.parse(
  await readFile(new URL("./bottle-sources.json", import.meta.url), "utf8"),
);
export async function bottle(name) {
  const source = sources[name];
  if (!source) throw Error("Unknown product");
  const bytes = await readFile(".local-db/bottles/" + source.file);
  return sharp(bytes, { limitInputPixels: 18000000 })
    .rotate()
    .resize({ height: 960, withoutEnlargement: true })
    .webp({ quality: 91 })
    .toBuffer();
}
export async function addBrands(q, id) {
  let added = 0;
  for (const [kind, rows] of Object.entries(brands)) {
    const [group] =
      await q`insert into menu_categories(restaurant_id,name) values(${id},${kind}) on conflict(restaurant_id,name) do update set name=excluded.name returning id`;
    for (const [name, style, price, large] of rows) {
      const existing =
        await q`select 1 from menu_items where restaurant_id=${id} and name=${name}`;
      if (existing.length) continue;
      const img = await bottle(name);
      const [photo] =
        await q`insert into photos(restaurant_id,content) values(${id},${img}) returning id`;
      const [item] =
        await q`insert into menu_items(restaurant_id,category,name,description,image,price,veg,station,created_at) values(${id},${group.id},${name},${serving(kind, style)},${"/photos/" + photo.id + "?fit=contain"},${price},true,'bar',clock_timestamp()) returning id`;
      if (large)
        await q`insert into menu_item_variants(restaurant_id,item,name,price) values(${id},${item.id},'60 ml pour',${large - price})`;
      added++;
    }
  }
  return added;
}
