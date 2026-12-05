/**
 * Utilidades de internacionalizacion para el Menu Bilingue (ES / EN) en
 * Menu QR (/m/[slug]/[table]) y Micro-sitio (/m/[slug]).
 */

export type MenuLanguage = "es" | "en";

export function localizedText(
  lang: MenuLanguage,
  esText: string | null | undefined,
  enText?: string | null,
): string {
  if (lang === "en" && enText && enText.trim().length > 0) {
    return enText.trim();
  }
  return esText ?? "";
}

export const MENU_COPY: Record<
  MenuLanguage,
  {
    tableLabel: string;
    waiterBtn: string;
    billBtn: string;
    searchPlaceholder: string;
    allCategories: string;
    quickFilter: string;
    all: string;
    popular: string;
    offers: string;
    vegetarian: string;
    spicy: string;
    glutenFree: string;
    nowBadge: string;
    viewAllHours: string;
    viewCurrentHours: string;
    addBtn: string;
    customizeBtn: string;
    addToOrder: string;
    viewOrder: string;
    sendToKitchen: string;
    billTitle: string;
    fullBillTab: string;
    splitByItemTab: string;
    paidBadge: string;
    remainingLabel: string;
    selectItemsHint: string;
    voluntaryTip: string;
    subtotal: string;
    tip: string;
    totalWithTip: string;
    payWithMp: string;
    payMyShareMp: string;
    requiredBadge: string;
    optionalBadge: string;
    chooseUpTo: (n: number) => string;
    chooseOne: string;
    openNow: string;
    closedNow: string;
    pickupLabel: string;
    deliveryLabel: string;
    orderNowPickup: string;
    yourOrder: string;
    confirmTakeoutOrder: string;
    trackOrder: string;
    greetings: {
      morning: string;
      afternoon: string;
      evening: string;
      lateNight: string;
      morningSub: string;
      afternoonSub: string;
      eveningSub: string;
      lateNightSub: string;
      availableNowPrefix: string;
    };
  }
> = {
  es: {
    tableLabel: "Mesa",
    waiterBtn: "Mesero",
    billBtn: "Cuenta",
    searchPlaceholder: "Buscar platillos, bebidas, postres...",
    allCategories: "Todos",
    quickFilter: "Filtro rápido:",
    all: "Todos",
    popular: "Populares",
    offers: "Ofertas",
    vegetarian: "Vegetarianos",
    spicy: "Picantes",
    glutenFree: "Sin gluten",
    nowBadge: "Ahora",
    viewAllHours: "Ver toda la carta",
    viewCurrentHours: "Ver solo carta actual",
    addBtn: "Agregar",
    customizeBtn: "Elegir",
    addToOrder: "Agregar a la orden",
    viewOrder: "Ver comanda de la Mesa",
    sendToKitchen: "🍳 Enviar Pedido a Cocina",
    billTitle: "Tu Cuenta",
    fullBillTab: "Cuenta completa",
    splitByItemTab: "Dividir por platillo",
    paidBadge: "Pagado",
    remainingLabel: "Pendiente",
    selectItemsHint: "Elige únicamente los platillos y cantidades que vas a pagar:",
    voluntaryTip: "Agregar propina voluntaria:",
    subtotal: "Subtotal:",
    tip: "Propina",
    totalWithTip: "Total con propina:",
    payWithMp: "Pagar con Mercado Pago",
    payMyShareMp: "Pagar mi parte con Mercado Pago",
    requiredBadge: "Obligatorio",
    optionalBadge: "Opcional",
    chooseUpTo: (n: number) => `Elige hasta ${n}`,
    chooseOne: "Elige 1 opción",
    openNow: "Abierto ahora",
    closedNow: "Cerrado ahora",
    pickupLabel: "Para llevar (Pick-up)",
    deliveryLabel: "A domicilio",
    orderNowPickup: "Pedir para llevar",
    yourOrder: "Tu pedido",
    confirmTakeoutOrder: "Confirmar pedido",
    trackOrder: "Seguimiento en vivo",
    greetings: {
      morning: "¡Buenos días!",
      afternoon: "¡Buenas tardes!",
      evening: "¡Buenas noches!",
      lateNight: "¡Buenas noches!",
      morningSub: "Desayunos y bebidas frescas disponibles ahora",
      afternoonSub: "Especialidades del mediodía y tarde",
      eveningSub: "Platillos de noche y coctelería de la casa",
      lateNightSub: "Sabores disponibles para cerrar la noche",
      availableNowPrefix: "Ahora disponible:",
    },
  },
  en: {
    tableLabel: "Table",
    waiterBtn: "Waiter",
    billBtn: "Check",
    searchPlaceholder: "Search dishes, drinks, desserts...",
    allCategories: "All",
    quickFilter: "Quick filter:",
    all: "All",
    popular: "Popular",
    offers: "Deals",
    vegetarian: "Vegetarian",
    spicy: "Spicy",
    glutenFree: "Gluten-free",
    nowBadge: "Now",
    viewAllHours: "Full menu",
    viewCurrentHours: "Current menu only",
    addBtn: "Add",
    customizeBtn: "Customize",
    addToOrder: "Add to order",
    viewOrder: "View order for Table",
    sendToKitchen: "🍳 Send Order to Kitchen",
    billTitle: "Your Check",
    fullBillTab: "Full check",
    splitByItemTab: "Split by item",
    paidBadge: "Paid",
    remainingLabel: "Remaining",
    selectItemsHint: "Select only the dishes and quantities you want to pay:",
    voluntaryTip: "Add optional tip:",
    subtotal: "Subtotal:",
    tip: "Tip",
    totalWithTip: "Total with tip:",
    payWithMp: "Pay with Mercado Pago",
    payMyShareMp: "Pay my share with Mercado Pago",
    requiredBadge: "Required",
    optionalBadge: "Optional",
    chooseUpTo: (n: number) => `Choose up to ${n}`,
    chooseOne: "Choose 1 option",
    openNow: "Open now",
    closedNow: "Closed now",
    pickupLabel: "Pick-up",
    deliveryLabel: "Delivery",
    orderNowPickup: "Order Takeout",
    yourOrder: "Your order",
    confirmTakeoutOrder: "Place order",
    trackOrder: "Live tracking",
    greetings: {
      morning: "Good morning!",
      afternoon: "Good afternoon!",
      evening: "Good evening!",
      lateNight: "Good evening!",
      morningSub: "Fresh breakfast and drinks available now",
      afternoonSub: "Midday & afternoon specialties",
      eveningSub: "Evening dishes & house cocktails",
      lateNightSub: "Late-night favorites available now",
      availableNowPrefix: "Available now:",
    },
  },
};
