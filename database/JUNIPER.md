# Juniper Social · local restaurant demo

Run **Open Juniper Social.command** from Finder on this Mac. The launcher opens separate Chrome sessions for the owner, kitchen 1, bar, waiter 1 and a guest at table 01. Leave Terminal open until you finish. It uses the supervised web app at http://127.0.0.1:3100. The private sheet in ~/Library/Application Support/DineFlow/Juniper Social.html contains all seven demo logins and 12 initial table links. If you rotate a table QR, use its new link from the dashboard.

Use **Open Juniper Bar.command** for the bar alone. The owner can change the preparation station on the Menu page. Use the signed-in kitchen, bar and waiter windows to process an order. Use the owner window to manage menu items, see reports or download QR codes. Orders and manually recorded receipts persist in the demo restaurant. There is no real payment processing or email delivery.

The restaurant was created as a separate tenant with a one-year Growth trial. Keep the .test accounts local. Prices are illustrative and vegetarian markers are sample data. Confirm ingredients, permissions and menu details before a real launch.

## Menu and photo credits

The local preview uses [TheMealDB](https://www.themealdb.com/api.php), [TheCocktailDB](https://www.thecocktaildb.com/api.php) and the original bundled images. Replace preview photos or confirm licensing before commercial use.

### Starters

- **Chicken Lollipop** · ₹329 · Six crisp chicken drumettes, chilli garlic glaze and a lime wedge. [Photo](https://www.themealdb.com/images/media/meals/nz0lg71784671684.jpg)
- **Sesame Cucumber Salad** · ₹169 · Cool cucumber, toasted sesame, spring onions and rice vinegar. [Photo](https://www.themealdb.com/images/media/meals/93iok31766436070.jpg)
- **Chicken Karaage** · ₹349 · Japanese fried chicken with ginger, soy and a side of lemon mayo. [Photo](https://www.themealdb.com/images/media/meals/tyywsw1505930373.jpg)
- **Charred Masala Corn** · ₹199 · Grilled corn, eggless garlic mayo, cheese and chilli lime dust. [Photo](https://www.themealdb.com/images/media/meals/k1if4d1782589892.jpg)
- **Crispy Cassava Fries** · ₹229 · Golden yuca wedges with smoked paprika and mint yoghurt. [Photo](https://www.themealdb.com/images/media/meals/j223gc1784579841.jpg)
- **Punjabi Samosa** · ₹149 · Two flaky pastries stuffed with spiced potato and peas, served with tamarind chutney. [Bundled photo](../public/1601050690597-df0568f70950.jpg)

### Main Course

- **Butter Chicken** · ₹389 · Tandoori chicken in creamy tomato gravy finished with kasuri methi. [Bundled photo](../public/1603894584373-5ac82b2ae398.jpg)
- **Matar Paneer** · ₹319 · Green peas and paneer in a homestyle onion and tomato curry. [Photo](https://www.themealdb.com/images/media/meals/xxpqsy1511452222.jpg)
- **Chicken Handi** · ₹379 · Slow-cooked chicken with browned onions, ginger and warming spices. [Photo](https://www.themealdb.com/images/media/meals/wyxwsp1486979827.jpg)
- **Chicken Thali** · ₹399 · Chicken curry, basmati rice, dal and seasonal sides on one plate. [Bundled photo](../public/1585937421612-70a008356fbe.jpg)

### Rice & Biryani

- **Dum Lamb Biryani** · ₹469 · Tender lamb, fragrant basmati rice, caramelised onions and cucumber raita. [Photo](https://www.themealdb.com/images/media/meals/xrttsx1487339558.jpg)
- **Chicken Fried Rice** · ₹289 · Wok-fried rice with chicken, egg, spring onion and crushed pepper. [Photo](https://www.themealdb.com/images/media/meals/wuyd2h1765655837.jpg)

### Tandoor & Grills

- **Paneer Tikka** · ₹299 · Tandoor-roasted cottage cheese, capsicum, onion and mint chutney. [Bundled photo](../public/1567188040759-fb8a883dc6d8.jpg)
- **Tandoori Chicken** · ₹399 · Half a chicken marinated in hung curd, Kashmiri chilli and roasted cumin. [Photo](https://www.themealdb.com/images/media/meals/qptpvt1487339892.jpg)
- **Goan Recheado Fish** · ₹429 · Pan-roasted fish with tangy red chilli masala and pickled onions. [Photo](https://www.themealdb.com/images/media/meals/uwxusv1487344500.jpg)

### Seafood

- **Garlic Butter Prawns** · ₹459 · Prawns tossed with butter, chopped garlic, parsley and lemon. [Photo](https://www.themealdb.com/images/media/meals/u2lhqb1763331899.jpg)
- **Cajun Fish Tacos** · ₹389 · Two soft tortillas filled with spiced fish, cabbage slaw and lime crema. [Photo](https://www.themealdb.com/images/media/meals/uvuyxu1503067369.jpg)
- **Kung Pao Prawns** · ₹449 · Wok-tossed prawns with roasted peanuts, dry chillies and spring onions. [Photo](https://www.themealdb.com/images/media/meals/1525873040.jpg)

### Pasta

- **Chicken Alfredo Primavera** · ₹389 · Creamy pasta with chicken, garden vegetables and Parmesan. [Photo](https://www.themealdb.com/images/media/meals/syqypv1486981727.jpg)
- **Chilli Prawn Linguine** · ₹449 · Linguine tossed with prawns, garlic, red chilli and olive oil. [Photo](https://www.themealdb.com/images/media/meals/usywpp1511189717.jpg)

### House cocktails

- **Mojito** · ₹449 · White rum, fresh mint, lime and soda over crushed ice. [Photo](https://www.thecocktaildb.com/images/media/drink/metwgh1606770327.jpg)
- **Margarita** · ₹499 · Blanco tequila, orange liqueur and lime with a salted rim. [Photo](https://www.thecocktaildb.com/images/media/drink/5noda61589575158.jpg)
- **Piña Colada** · ₹479 · A frozen blend of rum, pineapple and coconut cream. [Photo](https://www.thecocktaildb.com/images/media/drink/upgsue1668419912.jpg)
- **Cosmopolitan** · ₹489 · Citrus vodka, triple sec, cranberry and a twist of lime. [Photo](https://www.thecocktaildb.com/images/media/drink/kpsajh1504368362.jpg)
- **Tequila Sunrise** · ₹489 · Tequila, fresh orange juice and a ribbon of grenadine. [Photo](https://www.thecocktaildb.com/images/media/drink/quqyqp1480879103.jpg)
- **Espresso Martini** · ₹529 · Vodka and coffee liqueur shaken with a fresh espresso shot. [Photo](https://www.thecocktaildb.com/images/media/drink/n0sx531504372951.jpg)

### Classic cocktails

- **Old Fashioned** · ₹549 · Bourbon, bitters and sugar with orange peel over a large cube. [Photo](https://www.thecocktaildb.com/images/media/drink/vrwquq1478252802.jpg)
- **Negroni** · ₹549 · Gin, Campari and sweet vermouth with a fresh orange slice. [Photo](https://www.thecocktaildb.com/images/media/drink/qgdu971561574065.jpg)
- **Whiskey Sour** · ₹499 · Bourbon shaken with lemon, sugar and aquafaba. [Photo](https://www.thecocktaildb.com/images/media/drink/hbkfsh1589574990.jpg)
- **Manhattan** · ₹579 · Rye whiskey, sweet vermouth, aromatic bitters and a cherry. [Photo](https://www.thecocktaildb.com/images/media/drink/yk70e31606771240.jpg)
- **Daiquiri** · ₹449 · White rum, freshly pressed lime and cane sugar, shaken and served up. [Photo](https://www.thecocktaildb.com/images/media/drink/mrz9091589574515.jpg)

### Long drinks

- **Long Island Iced Tea** · ₹649 · Vodka, gin, rum, tequila and triple sec with citrus and cola. [Photo](https://www.thecocktaildb.com/images/media/drink/wx7hsg1504370510.jpg)
- **Gin and Tonic** · ₹429 · London dry gin, chilled tonic water and a lime wedge. [Photo](https://www.thecocktaildb.com/images/media/drink/k0508k1668422436.jpg)
- **Moscow Mule** · ₹469 · Vodka, fiery ginger beer and fresh lime over ice. [Photo](https://www.thecocktaildb.com/images/media/drink/3pylqc1504370988.jpg)
- **Bloody Mary** · ₹449 · Vodka, tomato juice, lemon, celery and a dash of chilli sauce. [Photo](https://www.thecocktaildb.com/images/media/drink/t6caa21582485702.jpg)
- **Cuba Libre** · ₹399 · Rum, cola and a squeeze of lime in a tall glass. [Photo](https://www.thecocktaildb.com/images/media/drink/wmkbfj1606853905.jpg)

### Zero proof

- **Aloha Fruit Punch** · ₹229 · Pineapple, guava, citrus and ginger over ice. Alcohol-free. [Photo](https://www.thecocktaildb.com/images/media/drink/wsyvrt1468876267.jpg)
- **Thai Iced Tea** · ₹199 · Strong black tea, rich condensed milk and crushed ice. Alcohol-free. [Photo](https://www.thecocktaildb.com/images/media/drink/trvwpu1441245568.jpg)
- **Caffè Latte** · ₹179 · A double espresso with steamed milk and a fine layer of foam. [Bundled photo](../public/latte.jpg)
- **Masala Chai** · ₹99 · Milk tea simmered with ginger, crushed cardamom and cinnamon. [Bundled photo](../public/1544787219-7f47ccb76574.jpg)

## Branded drinks

These are demo prices in INR. The menu uses real product photos stored locally. All entries go to the bar.

### Beer

- **Kingfisher Premium** · Lager · 330 ml ₹249
- **Kingfisher Ultra** · Lager · 330 ml ₹299
- **Budweiser Magnum** · Strong lager · 330 ml ₹329
- **Heineken Original** · Lager · 330 ml ₹349
- **Corona Extra** · Pale lager · 330 ml ₹399

### Whisky & whiskey

- **Johnnie Walker Black Label** · Blended Scotch · 30 ml ₹409 · 60 ml ₹759
- **Chivas Regal 12** · Blended Scotch · 30 ml ₹429 · 60 ml ₹799
- **Jack Daniel’s Old No. 7** · Tennessee whiskey · 30 ml ₹389 · 60 ml ₹729
- **Jameson Irish Whiskey** · Irish whiskey · 30 ml ₹349 · 60 ml ₹649
- **Glenfiddich 12** · Single malt Scotch · 30 ml ₹549 · 60 ml ₹999

### Vodka

- **Absolut Original** · Classic vodka · 30 ml ₹299 · 60 ml ₹549
- **Smirnoff No. 21** · Classic vodka · 30 ml ₹229 · 60 ml ₹419
- **Grey Goose** · French vodka · 30 ml ₹449 · 60 ml ₹829

### Gin

- **Bombay Sapphire** · London dry gin · 30 ml ₹349 · 60 ml ₹649
- **Tanqueray London Dry** · London dry gin · 30 ml ₹369 · 60 ml ₹679
- **Hendrick’s Gin** · Cucumber and rose notes · 30 ml ₹469 · 60 ml ₹869

### Rum

- **Old Monk XXX** · Dark rum · 30 ml ₹199 · 60 ml ₹369
- **Bacardí Carta Blanca** · White rum · 30 ml ₹249 · 60 ml ₹459

### Tequila

- **Jose Cuervo Especial Gold** · Gold tequila · 30 ml ₹349 · 60 ml ₹649
- **Patrón Silver** · Silver tequila · 30 ml ₹549 · 60 ml ₹999


### Bottle photo sources

Product images for local demonstration. Confirm image rights before public use.

- [Kingfisher Premium](https://www.vipbottles.co.uk/product/kingfisher-lager-330ml/)
- [Kingfisher Ultra](https://beerbasket.in/product/ultra-kingfisher/)
- [Budweiser Magnum](https://beerbasket.in/product/budweiser-magnum-strong/)
- [Heineken Original](https://beerbasket.in/product/heineken/)
- [Corona Extra](https://beerbasket.in/product/corona-extra/)
- [Johnnie Walker Black Label](https://beerbasket.in/product/johnnie-walker-black-label/)
- [Chivas Regal 12](https://beerbasket.in/product/chivas-regal-12years/)
- [Jack Daniel’s Old No. 7](https://beerbasket.in/product/jack-daniels-old-no-7/)
- [Jameson Irish Whiskey](https://beerbasket.in/product/jameson-irish/)
- [Glenfiddich 12](https://beerbasket.in/product/glenfiddich-12years/)
- [Absolut Original](https://beerbasket.in/product/absolut/)
- [Smirnoff No. 21](https://beerbasket.in/product/smirnoff/)
- [Grey Goose](https://www.vipbottles.co.uk/product/grey-goose-vodka/)
- [Bombay Sapphire](https://beerbasket.in/product/bombay-sapphire-london-dry/)
- [Tanqueray London Dry](https://www.vipbottles.co.uk/product/tanqueray-gin-70cl/)
- [Hendrick’s Gin](https://www.vipbottles.co.uk/product/hendricks-gin/)
- [Old Monk XXX](https://beerbasket.in/product/old-monk/)
- [Bacardí Carta Blanca](https://www.vipbottles.co.uk/product/bacardi-carta-blanca/)
- [Jose Cuervo Especial Gold](https://www.vipbottles.co.uk/product/jose-cuervo-gold-tequila-70cl/)
- [Patrón Silver](https://www.vipbottles.co.uk/product/patron-silver/)
