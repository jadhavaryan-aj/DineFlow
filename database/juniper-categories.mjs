export const courses = [
  "Starters",
  "Main Course",
  "Rice & Biryani",
  "Tandoor & Grills",
  "Seafood",
  "Pasta",
];
export const beverages = [
  "House cocktails",
  "Classic cocktails",
  "Long drinks",
  "Zero proof",
  "Beer",
  "Whisky & whiskey",
  "Vodka",
  "Gin",
  "Rum",
  "Tequila",
];
export async function orderCategories(q, id) {
  for (const [n, name] of [...courses, ...beverages].entries()) {
    await q`update menu_categories set display_order=${n + 1} where restaurant_id=${id} and name=${name}`;
  }
}
