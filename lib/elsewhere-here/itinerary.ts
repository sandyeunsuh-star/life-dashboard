import type {
  WorldTourChecklistItem,
  WorldTourSeason,
} from "@/lib/supabase/types/elsewhere-here";

export type WorldTourSeedMonth = {
  month: number;
  city: string;
  country: string;
  season: WorldTourSeason;
  climate_note: string;
  why_it_fits: string;
  at_home_ritual: string;
  outside_outing: string;
  beauty_hair: string;
  wardrobe_bag: string;
  cultural_habit: string;
  signature_dish: string;
  dish_notes: string;
  checklist: WorldTourChecklistItem[];
};

const checklistLabels = [
  "At-home vibe",
  "Seoul outing",
  "Beauty & bag persona",
  "Cultural habit",
  "Cook the signature dish",
];

function checklist(month: number): WorldTourChecklistItem[] {
  return checklistLabels.map((label, index) => ({
    id: `${month}-${index + 1}`,
    label,
    done: false,
  }));
}

export const WORLD_TOUR_ITINERARY: WorldTourSeedMonth[] = [
  {
    month: 1,
    city: "Copenhagen",
    country: "Denmark",
    season: "Winter",
    climate_note: "Seoul: -5.5°C to 2.1°C, coldest & driest",
    why_it_fits:
      "Dark, dry, freezing January is peak hygge season—turning brutal cold into an excuse for extreme indoor comfort.",
    at_home_ritual:
      "Candlelight and warm lamps from 4 PM onward, thick wool socks, hot water bottle while knitting, cardamom buns (kanelsnurrer) or open-faced rye sandwiches (smørrebrød).",
    outside_outing:
      "Structured wool coat, minimalist Nordic café/bakery in Seochon or Hannam-dong for pour-over and pastry, quiet browse through an independent design bookshop.",
    beauty_hair:
      "Dewy, bare-faced skin—heavy barrier moisturizer, lip balm, brushed-up brows. Hair loose/windblown or tortoiseshell claw clip.",
    wardrobe_bag:
      "Oversized wool scarf, chunky leather boots, giant canvas tote. Bag: hand cream, lip balm, sunglasses (winter glare), knit beanie.",
    cultural_habit:
      "Arbejdsglæde & boundaries—when the sun sets, work stops. Bike/walk-everywhere confidence.",
    signature_dish: "Kardemommesnurrer (Danish Cardamom Buns)",
    dish_notes:
      "Knotted sweet dough with freshly crushed green cardamom, butter, and pearl sugar.",
    checklist: checklist(1),
  },
  {
    month: 2,
    city: "Sapporo / Hokkaido",
    country: "Japan",
    season: "Winter",
    climate_note: "Seoul: -3.2°C to 5.1°C, frosty & snowy",
    why_it_fits:
      "Late winter's biting wind and snow flurries beg for steaming bowls, milky coffee, and hot-spring vibes.",
    at_home_ritual:
      "Miso butter corn ramen or Japanese cream stew; nightly hot-bath/foot-soak with hinoki or yuzu salts; Ryuichi Sakamoto or ambient winter jazz.",
    outside_outing:
      "Authentic kissaten in Euljiro or Yeonnam-dong for dark-roast drip coffee and thick toast, or brisk walk right after a snow shower.",
    beauty_hair:
      "Ultra-hydrated plump glass skin (sheet masks), sheer pink blush higher on cheeks, glossy tinted lip balm.",
    wardrobe_bag:
      "Soft tonal neutrals (cream, camel, charcoal), fluffy textures, neat footwear. Bag: tenugui/cotton handkerchief, pocket hand warmers (kairo), mini facial mist.",
    cultural_habit:
      "Micro-mindfulness & omotenashi—right mug for a hot drink, folding scarf neatly, shoes off as a transition ritual.",
    signature_dish: "Sapporo Miso Butter Corn Ramen",
    dish_notes:
      "Or Hokkaido Cream Stew—seared miso paste with aromatics, sweet corn, melting butter.",
    checklist: checklist(2),
  },
  {
    month: 3,
    city: "Kyoto",
    country: "Japan",
    season: "Spring",
    climate_note: "Seoul: 1.9°C to 11.0°C, crisp early spring",
    why_it_fits:
      "Cool transitional chill matches Kyoto's quiet temple-morning energy.",
    at_home_ritual:
      "Whisked ceremonial matcha or hojicha in ceramic bowls; clay-pot rice (donabe), pickled veggies, miso soup; minimalist plum or magnolia branch.",
    outside_outing:
      "Quiet stone-wall paths of Samcheong-dong or Changdeokgung's Secret Garden early on a weekday morning.",
    beauty_hair:
      "“No-makeup” makeup, serene matte-velvet skin, groomed brows, muted tea-rose or brick-brown lip stain. Whisper-quiet scents (cedar, white tea, hinoki).",
    wardrobe_bag:
      "Relaxed sculptural silhouettes in moss, indigo, taupe, raw linen/cotton. Bag: small folding fan or silk pouch, lip balm, pocket notebook, tiny tin of matcha/mints.",
    cultural_habit:
      "Ma (the beauty of empty space)—leave pauses in your day without filling every silent minute.",
    signature_dish: "Takikomi Gohan",
    dish_notes:
      "Seasoned clay-pot/rice-cooker rice with dashi, soy, mirin, mushrooms, root veggies, aburaage, crispy okoge.",
    checklist: checklist(3),
  },
  {
    month: 4,
    city: "Paris",
    country: "France",
    season: "Spring",
    climate_note: "Seoul: 8.0°C to 17.9°C, cherry blossoms & trench coats",
    why_it_fits:
      "Mild, breezy days and blooming trees—made for trench coats, light knits, and sidewalk cafés.",
    at_home_ritual:
      "Tartine breakfast with cultured butter & flaky salt; 6 PM apéro hour with dry white wine or sparkling water, olives, and radishes; Françoise Hardy & L'Impératrice playlist.",
    outside_outing:
      "Practice being a flâneur in Yeonnam-dong or Seochon—no pace tracking, no destination, bakery stop for a croissant, bench people-watching.",
    beauty_hair:
      "One focal point rule—barely-there skin with smudged red lip or kohl eyeliner with balm. Second-day hair texture.",
    wardrobe_bag:
      "Trench coat, straight-leg jeans, ballet flats or loafers. Bag: travel spray of woody/floral perfume, red lipstick, pocket paperback, folded mesh market bag.",
    cultural_habit:
      "Direct eye contact and unhurried presence—greet shopkeepers warmly, never eat while walking.",
    signature_dish: "Croque Madame or Salade Lyonnaise",
    dish_notes:
      "Master silky Béchamel for Croque Madame; or make Salade Lyonnaise with crisp lardons, poached egg, Dijon-shallot vinaigrette.",
    checklist: checklist(4),
  },
  {
    month: 5,
    city: "Milan",
    country: "Italy",
    season: "Spring",
    climate_note: "Seoul: 13.5°C to 23.6°C, warm sunny outdoor season",
    why_it_fits:
      "May is Seoul's golden patio weather—warm enough for linen, sunglasses, and long evenings outside.",
    at_home_ritual:
      "Afternoon espresso or iced shakerato; burrata with ripe tomatoes, olive oil, and fresh basil.",
    outside_outing:
      "Outdoor terrace café in Seongsu-dong or Haebangchon around 5 PM for aperitivo (Campari spritz or bitter soda, salty chips, olives).",
    beauty_hair:
      "Sun-kissed warmth, bronzer across nose/cheekbones, curled lashes with black mascara, glossy espresso-brown or warm berry lips, voluminous glossy hair.",
    wardrobe_bag:
      "Sharp tailoring even when casual, sunglasses always on outside, structured leather bag, gold hoops. Bag: sunglasses, bold perfume rollerball, blotting papers, mints.",
    cultural_habit:
      "La bella figura—carry yourself with confidence and treat everyday errands with intention.",
    signature_dish: "Risotto alla Milanese",
    dish_notes:
      "Arborio/Carnaroli rice with saffron, white wine, cold butter, Parmigiano-Reggiano (mantecatura).",
    checklist: checklist(5),
  },
  {
    month: 6,
    city: "Lisbon",
    country: "Portugal",
    season: "Summer",
    climate_note: "Seoul: 18.7°C to 27.6°C, warm early month",
    why_it_fits:
      "Bright, breezy warmth before heavy July rains mirrors Lisbon's tiled hills and coastal light.",
    at_home_ritual:
      "Windows open, soft fado or Portuguese indie, tinned seafood boards (conservas) with crusty bread, lemon, chilled Vinho Verde; azulejo-inspired craft.",
    outside_outing:
      "Hilly skyline walk (Ihwa Mural Village, Huam-dong, or Naksan Park) before golden hour.",
    beauty_hair:
      "Salty beachy hair, moisturized collarbones, minimal face makeup, sun-bright coral or sheer red balm.",
    wardrobe_bag:
      "Crisp white cotton, faded denim, woven straw/canvas bag, flat leather sandals. Bag: SPF stick, sunglasses, hair tie, light scarf.",
    cultural_habit:
      "Desenrascanço (resourceful chill)—take the scenic detour and let the day unfold slowly.",
    signature_dish: "Amêijoas à Bulhão Pato",
    dish_notes:
      "Garlicky white wine clams steamed with olive oil, sliced garlic, dry white wine, lemon, cilantro.",
    checklist: checklist(6),
  },
  {
    month: 7,
    city: "Chiang Mai",
    country: "Thailand",
    season: "Summer",
    climate_note: "Seoul: 22.3°C to 30.0°C, hottest & monsoon rain",
    why_it_fits:
      "Lean all the way into tropical rainy-season mode during Seoul's humidity and downpours.",
    at_home_ritual:
      "Iced lemongrass-ginger tea or Thai iced coffee; window cracked to hear rain, fan on; green curry or mango sticky rice.",
    outside_outing:
      "Steamy greenhouse cafés (Paju botanical cafés or Seoul Botanic Park in Magok).",
    beauty_hair:
      "Fresh dewy skin, lightweight sunscreen, waterproof mascara/clear brow gel, juicy gradient lip tint; sleek bun or claw clip.",
    wardrobe_bag:
      "Breathable loose linen, rayon, or cotton. Bag: compact folding umbrella/parasol, cooling wipes or yadom inhaler, insulated bottle for iced tea.",
    cultural_habit:
      "Sabai sabai—slow your walking pace by 30%, drink something cold, keep your mood light.",
    signature_dish: "Khao Soi",
    dish_notes:
      "Northern Thai coconut curry noodles topped with crispy fried egg noodles, pickled mustard greens, shallots, lime.",
    checklist: checklist(7),
  },
  {
    month: 8,
    city: "Greek Islands (Crete / Naxos)",
    country: "Greece",
    season: "Summer",
    climate_note: "Seoul: 22.3°C to 30.0°C, peak heat",
    why_it_fits:
      "Brutal August sun calls for staying indoors during the blazing afternoon and living slowly in the evening.",
    at_home_ritual:
      "Cold cucumber-dill salads, lemon-herb olives, pita, Greek yogurt with honey & walnuts; curtains half-drawn for mid-afternoon reading rest; white-and-blue simplicity.",
    outside_outing:
      "Post-6:30 PM stroll along Hangang River or Tancheon in breezy linen with iced coffee or lemon granita.",
    beauty_hair:
      "Zero foundation, glowing skin, cream blush, lip oil, air-dried sea-salt waves.",
    wardrobe_bag:
      "Crisp white linen, delicate gold chains/rings, leather slides. Bag: mineral sunscreen, sunglasses, thick book, fig or citrus body mist.",
    cultural_habit:
      "Flip your circadian rhythm—2–5 PM is sacred indoor quiet time; socializing and walks happen after sunset.",
    signature_dish: "Briám",
    dish_notes:
      "Greek roasted summer vegetables—zucchini, eggplant, potatoes, tomatoes, onions, garlic, oregano, olive oil.",
    checklist: checklist(8),
  },
  {
    month: 9,
    city: "Mexico City",
    country: "Mexico",
    season: "Autumn",
    climate_note: "Seoul: 17.7°C to 26.2°C, late-month crisp skies",
    why_it_fits:
      "Warm golden afternoons and cooler evenings match CDMX's tree-lined creative vibe.",
    at_home_ritual:
      "Cinnamon-spiced café de olla, bright salsas, charred veggies, lime-heavy dishes, warm terracotta and marigold tones.",
    outside_outing:
      "Wander Itaewon or Hannam-dong side streets for great tacos, natural wine, and contemporary art galleries (like Leeum).",
    beauty_hair:
      "Fluffy laminated brows, warm terracotta blush, deep brick-red or berry lip; sleek shiny hair with hair oil.",
    wardrobe_bag:
      "Wide-leg trousers, crisp white tee, leather belt, bold silver or artisanal jewelry. Bag: lip tint, sunglasses, hand sanitizer, small notebook.",
    cultural_habit:
      "Sobremesa—stay at the table for 15–20 extra minutes after meals without rushing to clear plates.",
    signature_dish: "Homemade Salsa Macha",
    dish_notes:
      "Mexican chili crisp with dried chilies, peanuts, garlic, sesame; serve over seared fish/mushroom tacos.",
    checklist: checklist(9),
  },
  {
    month: 10,
    city: "Edinburgh",
    country: "Scotland",
    season: "Autumn",
    climate_note: "Seoul: 10.6°C to 20.2°C, clearest sightseeing weather",
    why_it_fits:
      "Crisp blue skies and cooling air are prime wool-sweater, tweed, and bookshop weather.",
    at_home_ritual:
      "Favorite hand-knit sweaters, proper pot of smoky black tea with shortbread, classic gothic/historical mystery novels, rainy-mood acoustic folk.",
    outside_outing:
      "Jeongdong-gil and Deoksugung Stonewall Walkway, stopping into a wood-paneled pub or quiet café for tea or cider.",
    beauty_hair:
      "Cozy flushed cheeks (cream berry blush), dark mascara, muted plum or rosewood lip, natural undone hair tucked under wool scarf.",
    wardrobe_bag:
      "Plaid, tweed, cable-knit wool sweaters, sturdy leather lace-up boots. Bag: compact umbrella, lip salve, hand cream, physical book.",
    cultural_habit:
      "Dry wit and storm-loving pride—“no bad weather, only the wrong sweater.”",
    signature_dish: "Cullen Skink",
    dish_notes:
      "Smoky velvety Scottish soup with smoked haddock/cod, tender potatoes, sweet leeks, cream, soda bread.",
    checklist: checklist(10),
  },
  {
    month: 11,
    city: "Munich / Bavaria",
    country: "Germany",
    season: "Autumn",
    climate_note: "Seoul: 3.5°C to 11.9°C, peak foliage & frosty late month",
    why_it_fits:
      "Falling leaves, chilly twilight, and early darkness beg for hearty comfort and woodsy warmth.",
    at_home_ritual:
      "Warm apple strudel or roasted root veggies with rosemary, spiced mulled apple cider (Glühwein style), scent of cloves and orange peel.",
    outside_outing:
      "Long foliage walk in Seoul Forest or Namsan before dusk; stop at a traditional bakery for dense rye bread or pretzels.",
    beauty_hair:
      "Clean healthy minimalism—well-moisturized skin, sheer/bare trimmed nails, neat brows, neutral lip balm, tidy straight hair/low ponytail.",
    wardrobe_bag:
      "Heavy wool coat, crisp collared shirt layered under knit vest, spotless leather boots. Bag: tissues, wooden comb, lip balm, sturdy reusable bag.",
    cultural_habit:
      "Feierabend—ironclad boundary when work ends, followed by a brisk Spaziergang (purposeful walk).",
    signature_dish: "Käsespätzle",
    dish_notes:
      "German cheese noodles with Emmental/Gruyère and deeply caramelized crispy onions.",
    checklist: checklist(11),
  },
  {
    month: 12,
    city: "Vienna",
    country: "Austria",
    season: "Winter",
    climate_note: "Seoul: -3.4°C to 4.2°C, festive dry cold",
    why_it_fits:
      "Dry sparkling cold and holiday lights make December peak Viennese coffeehouse season.",
    at_home_ritual:
      "Rich Melange or hot chocolate with whipped cream on a tiny tray alongside chocolate cake; classical waltzes or violin concertos.",
    outside_outing:
      "Grand high-ceilinged café or hotel lounge around Gwanghwamun or Myeongdong, holiday lights, concert or museum exhibit.",
    beauty_hair:
      "Quiet classic elegance—luminous matte skin, defined lashes, velvety classic red or deep burgundy lip, polished nails, low chignon or soft blowout.",
    wardrobe_bag:
      "Velvet, cashmere, dark wool, understated pearl or gold studs. Bag: rich hand cream, classic lipstick, silk scarf, warm spicy perfume vial.",
    cultural_habit:
      "The Coffeehouse Contract—one cup of coffee entitles you to occupy a café seat for hours with zero guilt.",
    signature_dish: "Apfelstrudel or Kaiserschmarrn",
    dish_notes:
      "Flaky apple strudel; or fluffy caramelized torn pancake with powdered sugar & plum compote.",
    checklist: checklist(12),
  },
];
