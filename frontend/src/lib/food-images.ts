/**
 * Imagen automática de un platillo cuando el restaurante no subió una propia.
 *
 * La imagen subida por el administrador siempre gana (ver `product-image.ts`).
 * Esta es la alternativa, y prefiere no mostrar foto antes que mostrar la
 * equivocada: unos chilaquiles con la foto de un cupcake es peor que la
 * imagen genérica.
 *
 * Cómo decide:
 * 1. Busca palabras completas (con su plural) en el nombre, no fragmentos:
 *    «gin» ya no coincide dentro de «original» ni «agua» dentro de «aguacate».
 * 2. En el nombre manda la primera coincidencia, que en español suele ser el
 *    platillo: «Tacos de carne asada» son tacos, «Café con leche» es café. Si
 *    dos grupos empatan en la misma posición, gana la frase más larga
 *    («coctel de camarón» frente a «coctel»).
 * 3. Si el nombre no dice nada, usa la descripción solo cuando apunta a un
 *    único grupo; si menciona varios («carne asada con papas»), es ambiguo.
 * 4. Si tampoco, usa la categoría («Bebidas», «Tacos»).
 * 5. Una bebida en una categoría de postres, o al revés, se descarta.
 * 6. Los grupos sin foto fiel usan la imagen genérica: así no se reutiliza
 *    una foto de otra comida.
 *
 * Solo decide lo visual (imagen y emoji) y sugiere notas. No inventa
 * etiquetas («Recién hecho») ni tiempos de preparación: el nombre no dice
 * cómo ni cuándo se prepara un platillo, y el comensal los tomaría como una
 * promesa del restaurante.
 */

export interface FoodVisual {
  image: string;
  emoji: string;
  suggestedNotes?: string[];
}

/** Ilustración neutra de un plato: se usa cuando no hay una foto que corresponda. */
export const GENERIC_FOOD_IMAGE = "/images/food/generic.svg";

type FoodKind = "drink" | "dessert" | "food";

interface FoodGroup {
  id: string;
  kind: FoodKind;
  /** Foto que muestra de verdad esta comida, o null si no hay una fiel. */
  image: string | null;
  emoji: string;
  suggestedNotes: string[];
  /** Palabras o frases ya normalizadas (sin acentos, en minúsculas). */
  keywords: string[];
}

const GROUPS: FoodGroup[] = [
  {
    id: "cafe",
    kind: "drink",
    image: "/images/food/cafe.jpg",
    emoji: "☕",
    suggestedNotes: ["Sin azúcar", "Leche deslactosada", "Leche de almendra", "Poco caliente", "Extra caliente", "Con canela"],
    keywords: ["cafe", "capuchino", "cappuccino", "latte", "espresso", "expreso", "americano", "moka", "mocha",
      "frappe", "te", "chai", "infusion", "chocolate caliente", "bebida caliente"],
  },
  {
    id: "papas",
    kind: "food",
    image: "/images/food/papas.jpg",
    emoji: "🍟",
    suggestedNotes: ["Salsa de queso aparte", "Bien doradas", "Poca sal", "Ketchup extra"],
    keywords: ["papa", "patata", "french fries", "papas a la francesa"],
  },
  {
    id: "leche",
    kind: "drink",
    image: "/images/food/leche.jpg",
    emoji: "🥛",
    suggestedNotes: ["Bien fría", "Tibia", "Deslactosada", "Con chocolate"],
    keywords: ["leche", "vaso de leche", "milk"],
  },
  {
    id: "burger",
    kind: "food",
    image: "/images/food/burger.jpg",
    emoji: "🍔",
    suggestedNotes: ["Sin cebolla", "Sin pepinillos", "Salsa aparte", "Carne bien cocida", "Sin mostaza"],
    keywords: ["hamburguesa", "burger", "cheeseburger"],
  },
  {
    id: "tacos",
    kind: "food",
    image: "/images/food/tacos.jpg",
    emoji: "🌮",
    suggestedNotes: ["Sin cebolla", "Sin cilantro", "Salsa aparte", "Con limón"],
    keywords: ["taco", "taquito", "gringa", "al pastor", "orden de pastor"],
  },
  {
    id: "desayuno",
    kind: "food",
    image: null,
    emoji: "🍳",
    suggestedNotes: ["Salsa verde", "Salsa roja", "Sin crema", "Huevos bien cocidos"],
    keywords: ["chilaquil", "chilaquiles", "huevo", "omelet", "omelette", "desayuno", "mollete", "hot cake",
      "hotcake", "pancake", "waffle", "enchilada", "enfrijolada", "molletes"],
  },
  {
    id: "alitas",
    kind: "food",
    image: "/images/food/alitas.jpg",
    emoji: "🍗",
    suggestedNotes: ["Salsa BBQ", "Salsa búfalo", "Aderezo ranch aparte", "Bien doradas"],
    keywords: ["alita", "wing", "boneless", "tender", "nugget"],
  },
  {
    id: "carne",
    kind: "food",
    image: "/images/food/carne.jpg",
    emoji: "🥩",
    suggestedNotes: ["Término medio", "Tres cuartos", "Bien cocido", "Tortillas de maíz", "Con cebollitas"],
    keywords: ["arrachera", "carne", "carne asada", "corte", "ribeye", "rib eye", "sirloin", "bistec", "filete",
      "costilla", "t-bone", "tomahawk", "parrillada"],
  },
  {
    id: "pasta",
    kind: "food",
    image: null,
    emoji: "🍝",
    suggestedNotes: ["Queso parmesano extra", "Sin perejil"],
    keywords: ["pasta", "espagueti", "spaghetti", "lasana", "lasagna", "fettuccine", "fetuccini", "alfredo",
      "raviol", "ravioles", "macarron", "macarrones", "penne"],
  },
  {
    id: "sopa",
    kind: "food",
    image: "/images/food/sopa.jpg",
    emoji: "🍲",
    suggestedNotes: ["Bien caliente", "Sin crema", "Limón aparte", "Tortillas calientes"],
    keywords: ["sopa", "caldo", "consome", "pozole", "crema de", "ramen", "menudo"],
  },
  {
    id: "mariscos",
    kind: "food",
    image: "/images/food/mariscos.jpg",
    emoji: "🦐",
    suggestedNotes: ["Salsa aparte", "Con aguacate extra", "Poco picante", "Con tostadas"],
    keywords: ["marisco", "mariscos", "camaron", "camarones", "pescado", "ceviche", "aguachile", "atun",
      "salmon", "pulpo", "coctel de camaron", "coctel de camarones", "coctel de mariscos", "coctel de pulpo",
      "filete de pescado", "filete de salmon", "filete de atun"],
  },
  {
    id: "guacamole",
    kind: "food",
    image: null,
    emoji: "🥑",
    suggestedNotes: ["Sin cebolla", "Con jalapeños aparte", "Totopos extra"],
    keywords: ["guacamole", "totopo", "nacho"],
  },
  {
    id: "queso",
    kind: "food",
    image: null,
    emoji: "🧀",
    suggestedNotes: ["Tortillas de harina", "Tortillas de maíz", "Con chorizo", "Bien derretido"],
    keywords: ["queso fundido", "quesadilla", "chistorra", "provoleta"],
  },
  {
    id: "pizza",
    kind: "food",
    image: "/images/food/pizza.jpg",
    emoji: "🍕",
    suggestedNotes: ["Bien dorada", "Orilla delgada", "Chile quebrado aparte", "Extra queso"],
    keywords: ["pizza", "calzone"],
  },
  {
    id: "pan",
    kind: "dessert",
    image: "/images/food/pan.jpg",
    emoji: "🥐",
    suggestedNotes: ["Calientito", "Con cajeta", "Con chocolate"],
    keywords: ["pan", "croissant", "cuernito", "dona", "churro", "concha", "bolillo", "baguette"],
  },
  {
    id: "postre",
    kind: "dessert",
    image: null,
    emoji: "🍰",
    suggestedNotes: ["Cuchara extra", "Sin canela", "Bien frío"],
    keywords: ["postre", "flan", "pastel", "helado", "tarta", "brownie", "pay", "cheesecake", "gelatina",
      "cupcake", "galleta", "crepa", "arroz con leche", "nieve", "pastelito"],
  },
  {
    id: "cerveza",
    kind: "drink",
    image: "/images/food/cerveza.jpg",
    emoji: "🍺",
    suggestedNotes: ["Vaso escarchado", "Con limón y sal", "Bien fría"],
    keywords: ["cerveza", "beer", "ipa", "michelada", "chela", "corona", "victoria", "modelo", "tecate",
      "indio", "heineken", "stout", "lager"],
  },
  {
    id: "coctel",
    kind: "drink",
    image: "/images/food/coctel.jpg",
    emoji: "🍸",
    suggestedNotes: ["Escarchado con sal", "Poco dulce", "Hielo frappé"],
    keywords: ["coctel", "cocktail", "margarita", "tequila", "mezcal", "mojito", "gin", "vodka", "ron",
      "whisky", "whiskey", "paloma", "pina colada", "carajillo", "aperol", "spritz"],
  },
  {
    id: "ensalada",
    kind: "food",
    image: "/images/food/ensalada.jpg",
    emoji: "🥗",
    suggestedNotes: ["Aderezo aparte", "Sin crutones", "Sin cebolla", "Extra aderezo"],
    keywords: ["ensalada", "salad", "bowl de verduras"],
  },
  {
    id: "bebida",
    kind: "drink",
    image: "/images/food/bebida.jpg",
    emoji: "🥤",
    suggestedNotes: ["Sin hielo", "Poco hielo", "Vaso con limón"],
    keywords: ["bebida", "agua", "agua mineral", "refresco", "soda", "jugo", "horchata", "jamaica",
      "limonada", "naranjada", "coca", "coca cola", "sprite", "licuado", "smoothie", "malteada"],
  },
];

const GENERIC_VISUAL: FoodVisual = {
  image: GENERIC_FOOD_IMAGE,
  emoji: "🍽️",
  suggestedNotes: ["Sin cebolla", "Salsa aparte", "Bien cocido"],
};

/** Palabras de categorías que dicen qué tipo de producto contienen. */
const CATEGORY_KINDS: { kind: FoodKind; keywords: string[] }[] = [
  {
    kind: "drink",
    keywords: ["bebida", "refresco", "cafe", "bar", "cerveza", "coctel", "cocteleria", "licor",
      "vino", "jugo", "agua", "mixologia"],
  },
  {
    kind: "dessert",
    keywords: ["postre", "dulce", "reposteria", "panaderia", "pasteleria", "helado", "nieve"],
  },
];

function normalize(text: string | null | undefined): string {
  return (text ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9ñ\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const keywordPatterns = new Map<string, RegExp>();

/** Palabra o frase completa, con plural opcional («taco», «tacos», «papas»). */
function keywordPattern(keyword: string): RegExp {
  let pattern = keywordPatterns.get(keyword);
  if (!pattern) {
    pattern = new RegExp(`(?:^|[^a-z0-9ñ])(${escapeRegExp(keyword)}(?:s|es)?)(?![a-z0-9ñ])`);
    keywordPatterns.set(keyword, pattern);
  }
  return pattern;
}

interface Match {
  group: FoodGroup;
  position: number;
  length: number;
}

/** La coincidencia más temprana de cada grupo en el texto. */
function findMatches(text: string): Match[] {
  if (!text) return [];
  const matches: Match[] = [];
  for (const group of GROUPS) {
    let best: Match | null = null;
    for (const keyword of group.keywords) {
      const found = keywordPattern(keyword).exec(text);
      if (!found) continue;
      const position = found.index + found[0].length - found[1].length;
      const length = found[1].length;
      if (!best || position < best.position || (position === best.position && length > best.length)) {
        best = { group, position, length };
      }
    }
    if (best) matches.push(best);
  }
  return matches;
}

/** En el nombre: la primera coincidencia; ante un empate exacto, ninguna. */
function pickFromName(matches: Match[]): FoodGroup | null {
  if (matches.length === 0) return null;
  const sorted = [...matches].sort((a, b) => a.position - b.position || b.length - a.length);
  const [first, second] = sorted;
  if (second && second.position === first.position && second.length === first.length) {
    return null;
  }
  return first.group;
}

/** En la descripción o la categoría: solo si todas apuntan al mismo grupo. */
function pickIfUnique(matches: Match[]): FoodGroup | null {
  return matches.length === 1 ? matches[0].group : null;
}

/**
 * Si la categoría es solo de bebidas o solo de postres. Una categoría mixta
 * («Café y pan») o de comida no descarta nada: un café en «Desayunos» es
 * normal.
 */
function categoryKind(category: string): FoodKind | null {
  if (!category) return null;
  const kinds = new Set<FoodKind>();
  for (const { kind, keywords } of CATEGORY_KINDS) {
    if (keywords.some((keyword) => keywordPattern(keyword).test(category))) {
      kinds.add(kind);
    }
  }
  for (const { group } of findMatches(category)) {
    if (group.kind !== "food") kinds.add(group.kind);
  }
  return kinds.size === 1 ? [...kinds][0] : null;
}

function toVisual(group: FoodGroup): FoodVisual {
  return {
    image: group.image ?? GENERIC_FOOD_IMAGE,
    emoji: group.emoji,
    suggestedNotes: group.suggestedNotes,
  };
}

/** Grupo de comida del platillo, o null si no hay uno claro. Exportado para pruebas. */
export function classifyFood(name: string, categoryName = "", description = ""): string | null {
  return resolveGroup(name, categoryName, description)?.id ?? null;
}

function resolveGroup(name: string, categoryName: string, description: string): FoodGroup | null {
  const normName = normalize(name);
  const normCategory = normalize(categoryName);
  const normDescription = normalize(description);

  const group =
    pickFromName(findMatches(normName)) ??
    pickIfUnique(findMatches(normDescription)) ??
    pickIfUnique(findMatches(normCategory));
  if (!group) return null;

  const kind = categoryKind(normCategory);
  if (kind && kind !== group.kind) {
    // Una bebida en «Postres» o un platillo en «Bebidas»: algo no cuadra y
    // es mejor la imagen genérica que una foto de otra cosa.
    return null;
  }
  return group;
}

export function getFoodVisual(name: string, categoryName = "", description = ""): FoodVisual {
  const group = resolveGroup(name, categoryName ?? "", description ?? "");
  return group ? toVisual(group) : GENERIC_VISUAL;
}

export function getCategoryEmoji(categoryName: string): string {
  const norm = normalize(categoryName);
  if (norm.includes("cafe") || norm.includes("caliente")) return "☕";
  if (norm.includes("bebida") || norm.includes("refresco") || norm.includes("liquido")) return "🥤";
  if (norm.includes("cerveza") || norm.includes("alcohol") || norm.includes("bar")) return "🍺";
  if (norm.includes("comida rapida") || norm.includes("fast food") || norm.includes("snack")) return "🍟";
  if (norm.includes("taco") || norm.includes("antojito")) return "🌮";
  if (norm.includes("carne") || norm.includes("corte") || norm.includes("asador")) return "🥩";
  if (norm.includes("lacteo") || norm.includes("leche") || norm.includes("queso")) return "🧀";
  if (norm.includes("postre") || norm.includes("dulce") || norm.includes("pastel")) return "🍰";
  if (norm.includes("desayuno") || norm.includes("huevo")) return "🍳";
  if (norm.includes("pasta") || norm.includes("italiana")) return "🍝";
  if (norm.includes("marisco") || norm.includes("pescado")) return "🦐";
  if (norm.includes("ensalada") || norm.includes("vegetariano") || norm.includes("verde")) return "🥗";
  if (norm.includes("sopa") || norm.includes("caldo")) return "🍲";
  return "🍽️";
}
