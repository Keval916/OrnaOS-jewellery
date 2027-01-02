"use client";

import { useMemo, useState } from "react";
import {
  Gem,
  ShieldCheck,
  ShoppingBag,
  Factory,
  BookOpen,
  Calculator,
  CheckCircle2,
  AlertTriangle,
  Mic,
  Camera,
  Scale,
  Search,
  Lock,
  Layers,
  Sparkles,
} from "lucide-react";

type GuideTab = "overview" | "core" | "showroom" | "manufacturing" | "accounts" | "calculators";
type GuideLang = "en" | "gu" | "hi";

const UI_TEXT: Record<GuideLang, {
  pageTitle: string;
  pageSubtitle: string;
  privacyBadge: string;
  heroBadge: string;
  heroTitle: string;
  heroDesc: string;
  ownerTitle: string;
  ownerDesc: string;
  staffTitle: string;
  staffDesc: string;
  quickTitle: string;
  quickSub: string;
  mapTitle: string;
  mapSub: string;
  thAction: string;
  thEntry: string;
  thWhere: string;
  searchPlaceholder: string;
  calc1Title: string;
  calc2Title: string;
  overTolMsg: string;
  withinTolMsg: string;
  tabLabels: Record<GuideTab, string>;
  quickCards: Array<{ q: string; menu: string; where: string; target: GuideTab }>;
}> = {
  en: {
    pageTitle: "OrnaOS — Customer User Guide (All 38 Menus)",
    pageSubtitle: "By Nexovio Digital Solutions • Core • Showroom • Manufacturing • OrnaBooks (Tally)",
    privacyBadge: "Privacy-Blurred Screenshots",
    heroBadge: "Complete Coverage: Zero Menus Missing",
    heroTitle: "Every Single OrnaOS Screen — Explained With Examples & Live Calculators",
    heroDesc: "Use the tabs above to explore every customer-facing screen across Core, Showroom, Manufacturing, and Accounts & Admin — with clear Click → Where Data Goes → Where It Shows arrows and live calculators.",
    ownerTitle: "1. BUSINESS OWNER",
    ownerDesc: "Installs your signed licence, adds Staff accounts with per-user permissions, and monitors Showroom, Workshop & OrnaBooks.",
    staffTitle: "2. STAFF & KARIGARS",
    staffDesc: "Managers, Accountants, Salespeople & Karigars see only the exact menus approved for their role.",
    quickTitle: "Simple Guide — Where To Go?",
    quickSub: "Click any question below to jump straight to that exact menu & workflow:",
    mapTitle: "Where Does My Data & Hisab Show?",
    mapSub: "Whenever you add an entry in one menu, OrnaOS automatically updates every connected report and ledger below:",
    thAction: "When You Add / Do This…",
    thEntry: "Where You Enter It",
    thWhere: "Where Data & Hisab Automatically Show →",
    searchPlaceholder: "Search any menu, route, or example...",
    calc1Title: "1. Live Jewellery Price & GST Demo",
    calc2Title: "2. Live Karigar Gold Loss & Alert Demo",
    overTolMsg: "OVER TOLERANCE — Owner Alert Triggered Automatically!",
    withinTolMsg: "Within Tolerance — Normal Karigar Settlement",
    tabLabels: { overview: "Overview & Flow", core: "Core Menus (7)", showroom: "Showroom (13)", manufacturing: "Manufacturing (11)", accounts: "Accounts & Admin (7)", calculators: "Live Calculators" },
    quickCards: [
      { q: "Want to add a new jewellery product?", menu: "Showroom → Product Catalogue", where: "Automatically shows in POS Billing, SmartWeigh, WhatsApp Samples & Stock Reports.", target: "showroom" },
      { q: "Want to send WhatsApp Offer Posters or Design Samples?", menu: "Showroom → WhatsApp Marketing / Catalogue", where: "1080×1080 HD poster with your logo & auto transparent PNG. 1-click Auto-Send via Meta Cloud API.", target: "showroom" },
      { q: "Want to make a GST Invoice PDF bill?", menu: "Showroom → POS Billing", where: "Updates Sales History, Stock & OrnaBooks Vouchers automatically.", target: "showroom" },
      { q: "Want to add or find certified diamonds?", menu: "Showroom → Stone Store / Stone Finder", where: "Only AVAILABLE stones appear in Customer Stone Finder.", target: "showroom" },
      { q: "Want to issue gold to a karigar or check balance?", menu: "Manufacturing → Karigars & Job Cards", where: "Over-tolerance loss triggers a red alert in Gold Hub & OrnaBooks.", target: "manufacturing" },
      { q: "Want to check P&L, Trial Balance, GST & Tally?", menu: "Administration → OrnaBooks (Tally)", where: "Auto-creates balanced vouchers. Manual Dr/Cr entries supported too.", target: "accounts" },
      { q: "Want to create a login for your staff?", menu: "Administration → Settings & Backups", where: "Staff see only the exact menus you approve for them.", target: "accounts" },
    ],
  },
  gu: {
    pageTitle: "OrnaOS — ગ્રાહક યુઝર ગાઈડ (બધા 38 મેનૂ)",
    pageSubtitle: "Nexovio Digital Solutions • કોર • શોરૂમ • મેન્યુફેક્ચરિંગ • OrnaBooks (Tally)",
    privacyBadge: "ગોપનીયતા-સુરક્ષિત સ્ક્રીનશૉટ્સ",
    heroBadge: "સંપૂર્ણ કવરેજ: એક પણ મેનૂ બાકી નથી",
    heroTitle: "OrnaOS ની દરેક સ્ક્રીન — ઉદાહરણ અને લાઈવ કેલ્ક્યુલેટર સાથે",
    heroDesc: "ઉપરના ટેબ દ્વારા કોર, શોરૂમ, મેન્યુફેક્ચરિંગ અને એકાઉન્ટ્સના દરેક મેનૂને સરળતાથી સમજો — ક્યાંથી એન્ટ્રી કરવી અને તેનો હિસાબ આપોઆપ ક્યાં દેખાશે તે બધું જ.",
    ownerTitle: "1. બિઝનેસ માલિક (OWNER)",
    ownerDesc: "સહી કરેલું લાયસન્સ ઈન્સ્ટોલ કરે, સ્ટાફ એકાઉન્ટ બનાવે અને શોરૂમ, વર્કશોપ તથા OrnaBooks નું નિયંત્રણ રાખે.",
    staffTitle: "2. સ્ટાફ અને કારીગર",
    staffDesc: "મેનેજર, એકાઉન્ટન્ટ, સેલ્સપર્સન અને કારીગરને ફક્ત તેમના માટે મંજૂર થયેલા મેનૂ જ દેખાય છે.",
    quickTitle: "સરળ માર્ગદર્શિકા — ક્યાં જવું?",
    quickSub: "કોઈ પણ કામ માટે નીચેના સવાલ પર ક્લિક કરો — તરત જ સાચું મેનૂ ખુલી જશે:",
    mapTitle: "કઈ વસ્તુ અને હિસાબ ક્યાં દેખાશે?",
    mapSub: "જ્યારે તમે એક મેનૂમાં એન્ટ્રી કરો છો, ત્યારે OrnaOS આપોઆપ નીચેના બધા રિપોર્ટ અપડેટ કરે છે:",
    thAction: "તમે શું ઉમેરો / કરો છો…",
    thEntry: "કયા મેનૂમાં એન્ટ્રી કરવી",
    thWhere: "ડેટા અને હિસાબ આપોઆપ ક્યાં દેખાશે →",
    searchPlaceholder: "કોઈ પણ મેનૂ કે ઉદાહરણ શોધો...",
    calc1Title: "1. લાઈવ દાગીના કિંમત અને GST ડેમો",
    calc2Title: "2. લાઈવ કારીગર ગોલ્ડ Loss % અને Alert ડેમો",
    overTolMsg: "TOLERANCE થી વધારે — માલિક માટે આપોઆપ Alert!",
    withinTolMsg: "Tolerance ની અંદર — સામાન્ય હિસાબ બરાબર છે",
    tabLabels: { overview: "ઝાંખી અને ફ્લો", core: "કોર મેનૂ (7)", showroom: "શોરૂમ (13)", manufacturing: "મેન્યુફેક્ચરિંગ (11)", accounts: "એકાઉન્ટ્સ / Tally (7)", calculators: "લાઈવ કેલ્ક્યુલેટર" },
    quickCards: [
      { q: "નવી દાગીનાની આઈટમ (Product) ઉમેરવી છે?", menu: "Showroom → Product Catalogue", where: "ઉમેર્યા પછી તે POS Billing, WhatsApp Samples અને Stock માં દેખાશે.", target: "showroom" },
      { q: "WhatsApp પર Offer Poster કે Design Samples મોકલવા છે?", menu: "Showroom → WhatsApp Marketing / Catalogue", where: "તમારા લોગો સાથે 1080×1080 HD પોસ્ટર + Auto Transparent PNG. Meta Cloud API થી 1-click Auto-Send.", target: "showroom" },
      { q: "ગ્રાહકનું બિલ (GST Invoice PDF) બનાવવું છે?", menu: "Showroom → POS Billing", where: "બિલ બન્યા પછી Sales History, Stock અને OrnaBooks માં આપોઆપ દેખાશે.", target: "showroom" },
      { q: "હીરા / પથ્થર (Diamond) ઉમેરવા કે શોધવા છે?", menu: "Showroom → Stone Store / Stone Finder", where: "ફક્ત AVAILABLE પથ્થર જ Customer Stone Finder માં દેખાશે.", target: "showroom" },
      { q: "કારીગરને સોનું આપવું છે કે બાકી હિસાબ જોવો છે?", menu: "Manufacturing → Karigars & Job Cards", where: "વધારે Loss હશે તો Gold Hub અને OrnaBooks માં લાલ Alert દેખાશે.", target: "manufacturing" },
      { q: "નફો-નુકસાન, Trial Balance, GST & Tally જોવું છે?", menu: "Administration → OrnaBooks (Tally)", where: "દરેક Sale/Purchase આપોઆપ વાઉચર બનશે. Manual Dr/Cr પણ કરી શકાશે.", target: "accounts" },
      { q: "સ્ટાફ માટે નવું લોગિન બનાવવું છે?", menu: "Administration → Settings & Backups", where: "જે મેનૂની મંજૂરી આપશો ફક્ત તે જ સ્ટાફને દેખાશે.", target: "accounts" },
    ],
  },
  hi: {
    pageTitle: "OrnaOS — ग्राहक यूज़र गाइड (सभी 38 मेनू)",
    pageSubtitle: "Nexovio Digital Solutions • कोर • शोरूम • मैन्युफैक्चरिंग • OrnaBooks (Tally)",
    privacyBadge: "गोपनीयता-सुरक्षित स्क्रीनशॉट्स",
    heroBadge: "संपूर्ण कवरेज: कोई मेनू छूटा नहीं",
    heroTitle: "OrnaOS की हर स्क्रीन — उदाहरण और लाइव कैलकुलेटर के साथ",
    heroDesc: "ऊपर दिए टैब से कोर, शोरूम, मैन्युफैक्चरिंग और अकाउंट्स के सभी मेनू को आसानी से समझें — कहाँ एंट्री करें और उसका हिसाब अपने-आप कहाँ दिखेगा।",
    ownerTitle: "1. बिज़नेस मालिक (OWNER)",
    ownerDesc: "साइन किया हुआ लाइसेंस इंस्टॉल करें, स्टाफ अकाउंट बनाएं और शोरूम, वर्कशॉप व OrnaBooks को नियंत्रित करें।",
    staffTitle: "2. स्टाफ और कारीगर",
    staffDesc: "मैनेजर, अकाउंटेंट, सेल्समैन और कारीगर को केवल उनके लिए अनुमत मेनू ही दिखते हैं।",
    quickTitle: "आसान गाइड — कहाँ जाएं?",
    quickSub: "किसी भी काम के लिए नीचे सवाल पर क्लिक करें — तुरंत सही मेनू खुलेगा:",
    mapTitle: "मेरा डेटा और हिसाब कहाँ दिखेगा?",
    mapSub: "जब आप एक मेनू में एंट्री करते हैं, OrnaOS अपने-आप नीचे की सभी रिपोर्ट अपडेट कर देता है:",
    thAction: "जब आप यह जोड़ते / करते हैं…",
    thEntry: "कहाँ एंट्री करें",
    thWhere: "डेटा और हिसाब अपने-आप कहाँ दिखेगा →",
    searchPlaceholder: "कोई भी मेनू या उदाहरण खोजें...",
    calc1Title: "1. लाइव ज्वेलरी मूल्य और GST डेमो",
    calc2Title: "2. लाइव कारीगर गोल्ड Loss % और Alert डेमो",
    overTolMsg: "TOLERANCE से अधिक — मालिक को स्वतः Alert!",
    withinTolMsg: "Tolerance के अंदर — सामान्य हिसाब सही है",
    tabLabels: { overview: "सारांश और फ्लो", core: "कोर मेनू (7)", showroom: "शोरूम (13)", manufacturing: "मैन्युफैक्चरिंग (11)", accounts: "अकाउंट्स / Tally (7)", calculators: "लाइव कैलकुलेटर" },
    quickCards: [
      { q: "नया ज्वेलरी प्रोडक्ट जोड़ना है?", menu: "Showroom → Product Catalogue", where: "जोड़ने के बाद POS Billing, WhatsApp Samples और Stock में अपने-आप दिखेगा।", target: "showroom" },
      { q: "WhatsApp पर Offer Poster या Design Samples भेजने हैं?", menu: "Showroom → WhatsApp Marketing / Catalogue", where: "आपके लोगो के साथ 1080×1080 HD पोस्टर + Auto Transparent PNG। Meta Cloud API से 1-click Auto-Send।", target: "showroom" },
      { q: "ग्राहक का GST Invoice PDF बिल बनाना है?", menu: "Showroom → POS Billing", where: "Sales History, Stock और OrnaBooks में अपने-आप अपडेट होगा।", target: "showroom" },
      { q: "डायमंड / स्टोन जोड़ना या खोजना है?", menu: "Showroom → Stone Store / Stone Finder", where: "केवल AVAILABLE स्टोन ही Customer Stone Finder में दिखते हैं।", target: "showroom" },
      { q: "कारीगर को सोना देना है या बकाया हिसाब देखना है?", menu: "Manufacturing → Karigars & Job Cards", where: "अधिक Loss होने पर Gold Hub और OrnaBooks में लाल Alert दिखेगा।", target: "manufacturing" },
      { q: "लाभ-हानि, Trial Balance, GST व Tally देखना है?", menu: "Administration → OrnaBooks (Tally)", where: "हर Sale/Purchase अपने-आप वाउचर बनेगा। Manual Dr/Cr भी उपलब्ध है।", target: "accounts" },
      { q: "स्टाफ के लिए नया लॉगिन बनाना है?", menu: "Administration → Settings & Backups", where: "स्टाफ को केवल वही मेनू दिखेंगे जिनकी आप अनुमति देंगे।", target: "accounts" },
    ],
  },
};

interface MenuItemGuide {
  title: string;
  route: string;
  role: string;
  purpose: string;
  steps: string[];
  flow: string;
  example: string;
}

const CORE_MENUS: MenuItemGuide[] = [
  {
    title: "Dashboard",
    route: "/",
    role: "Owner / Staff",
    purpose: "Live business snapshot across showroom sales, gold position, pending orders, alerts, and daily KPIs.",
    steps: ["Open Dashboard after sign-in.", "Check KPI cards (Sales, Gold Balance, Active Jobs, Pending Alerts).", "Click any alert or chart to jump straight into the underlying record."],
    flow: "Click Dashboard → Live KPIs & Alerts → Click alert to jump to POS / Job Card / OrnaBooks",
    example: "Today: 24K ₹12,731/g | Active Orders: 15 | Karigar Loss Alerts: 7 — click alert to review.",
  },
  {
    title: "Gold & Silver Rates",
    route: "/rates",
    role: "All Roles",
    purpose: "Automatic live bullion rate feed updating every 60 seconds with manual override option and rate history.",
    steps: ["Rates refresh automatically in the header pill (24K | 22K).", "Open /rates to inspect 24K, 22K, 18K & Silver 999.", "Use manual rate entry only if setting a custom counter rate."],
    flow: "Auto-syncs every 60s → Saved in Rate History → Instantly updates Catalogue & POS prices",
    example: "22K rate changes from ₹7,200/g → ₹7,250/g — all catalogue & POS prices recalculate automatically.",
  },
  {
    title: "SmartWeigh Tagging",
    route: "/smartweigh",
    role: "Showroom / Staff",
    purpose: "Captures real gross weights from USB/Serial digital scales (or manual mode) and prints barcode + QR jewellery tags.",
    steps: ["Click Connect Weighing Scale (9600 baud) or choose Manual Entry Mode.", "Select purity & category, enter stone weight if any.", "Click Save & Generate Tag to print Code128 barcode + QR label (.zpl supported)."],
    flow: "Weigh item → Save Tag → Prints Barcode/QR → Ready to scan in POS Billing",
    example: "Gross 22.638 g, Stone 0.000 g, 22K (916) → Fine Gold 20.736 g + scannable tag JW-RIN-NEW.",
  },
  {
    title: "Smart Worker Mode",
    route: "/worker",
    role: "Karigar / Staff",
    purpose: "Simple, mobile/tablet-friendly QR job-card scanner view strictly scoped to a worker's assigned jobs.",
    steps: ["Karigar signs in or scans a printed QR Job Card.", "Views assigned target weight, purity, and due date.", "Updates stage progress without seeing confidential financials or other karigars."],
    flow: "Scan Job QR → Update Stage → Live status updates on Manager's Production Board",
    example: "Scan JC-001 → see 2 Ladies Rings due tomorrow → mark stage Polishing complete.",
  },
  {
    title: "Jewellery Vision & Tag Reader",
    route: "/vision",
    role: "Showroom / Workshop",
    purpose: "1-click jewellery type detection (distinguishing clasp Bracelets vs rigid Bangles), rejects humans/blurry shots, and reads printed weight & barcode tags.",
    steps: ["Upload a clean JPG/PNG/WebP photo or click Use Webcam.", "Click Detect Jewellery Type.", "Review single Final Match + Printed Weight / Barcode card (or 'Weight not detected')."],
    flow: "Upload/Webcam → Click Detect → Shows Single Match + Printed Weight & Barcode",
    example: "Tag photo 'gold ring / 5.57 Gr' → Final Match: gold ring | Weight: 5.57 Gr | Always verify physically on certified scale.",
  },
  {
    title: "AI Control Center",
    route: "/ai-center",
    role: "Owner / Manager",
    purpose: "Central automation & AI assistant console for reviewing pending approvals, scheduled summaries, and emergency AI pause.",
    steps: ["Open AI Center to view running/completed automations.", "Approve or reject high-risk recommendations before execution.", "Toggle AI Pause or automation mode (Manual / Assisted / Autopilot) anytime."],
    flow: "AI detects issue → Appears in Approval Queue → Owner Approves/Rejects → Logged in Audit History",
    example: "AI flags '7 karigars above wastage tolerance' — Owner reviews supporting job cards before approving action.",
  },
  {
    title: "Powerful Features",
    route: "/features",
    role: "All Roles",
    purpose: "Quick-launch directory highlighting OrnaOS AI tools, offline resilience, hardware integrations, and shortcut actions.",
    steps: ["Open /features to discover enabled capabilities.", "Click any module card to jump directly into that workflow."],
    flow: "Click Feature Card → Opens target module directly",
    example: "Launch Voice Entry, Profit Simulator, SmartWeigh, or OrnaBooks in one click.",
  },
];

const SHOWROOM_MENUS: MenuItemGuide[] = [
  {
    title: "Customers & Suppliers",
    route: "/showroom/parties",
    role: "Showroom / Owner",
    purpose: "Master directory of retail customers, wholesale buyers, bullion dealers, and stone suppliers with custom pricing rules.",
    steps: ["Click Add Customer or Add Supplier.", "Enter name, WhatsApp/phone, GSTIN, city, and optional custom pricing rule.", "Track full purchase history and outstanding balances per party."],
    flow: "Add Party → Saved in Directory → Appears in POS Billing, Purchases & Stone Finder",
    example: "Customer: Aarav Mehta (9825001122) — linked automatically to POS invoices, orders, and WhatsApp stone shares.",
  },
  {
    title: "Stone Store",
    route: "/showroom/stone-store",
    role: "Showroom / Inventory",
    purpose: "Individual certified stone inventory (IGI/GIA) with append-only movement history — never edited or deleted.",
    steps: ["Add stones individually with Stone No, Cert No, Carat, Shape, Colour, Clarity & Cost.", "Issue stones to Job Cards by Stone ID.", "Log returns, set stones, missing reports (linked to karigar), or supplier debit notes."],
    flow: "Add Stone → Log Movement → Shows in Customer Stone Finder (if AVAILABLE) & OrnaBooks valuation",
    example: "STN-001 (0.75 ct, Round, E, VVS1, IGI-9001) → Issued to Job JC-012 → Marked SET in bridal ring.",
  },
  {
    title: "Customer Stone Finder",
    route: "/stone-finder",
    role: "Showroom Sales",
    purpose: "Customer-facing filter that strictly shows AVAILABLE stones only (never memo, lost, sold, or karigar-held).",
    steps: ["Filter by Stock No, Cert #, Shape, Carat range, Colour, Clarity, or Price.", "If zero exact matches, review closest available alternatives.", "Place a 2-hour Hold (with consent) or share cert & price directly on WhatsApp."],
    flow: "Filter Available → Hold 2 Hours / Click WhatsApp → Opens customer chat with cert & price",
    example: "Search Round 0.50–1.00 ct, E/VVS1 → 3 available stones shown → 1-tap WhatsApp quote sent.",
  },
  {
    title: "Product Catalogue",
    route: "/showroom/catalogue",
    role: "Showroom / Owner",
    purpose: "Full jewellery SKU master with photos, purity, gross/stone/net weight, making charges, HUID, tray location, live prices, category filters & WhatsApp Design Samples sharing.",
    steps: ["Click Add Product, upload photo (optional AI tagging), enter gross & stone weights.", "Filter by Category (Rings, Bangles, Necklaces, etc.) and tick multiple products to share as WhatsApp Design Samples.", "Select an existing customer (or quick-add a number) and click Send WhatsApp (includes clickable photo URL + PNG copy, or Auto-Send via Meta Cloud API)."],
    flow: "Add Product → Auto Net Wt & Live Price → POS Billing + Category-wise WhatsApp Design Samples",
    example: "Tick 2× 22K Ladies Rings → Pick customer → Send WhatsApp delivers code, purity, net weight, live estimate & product photo.",
  },
  {
    title: "WhatsApp Marketing & Offer Post",
    route: "/showroom/marketing",
    role: "Showroom / Owner",
    purpose: "Create branded 1080×1080 HD WhatsApp offer posters with your own showroom logo, product photo (auto transparent PNG background removal), live 24K/22K rate badge & single/multi customer sending.",
    steps: ["Pick an Offer Template, customize colours/layout, upload your Showroom Logo & Product Photo (background auto-removes to transparent PNG).", "Go to Tab 2 (Single / Multi WhatsApp): showroom customers load automatically — search, select 1 or many, or quick-add a new number.", "With Meta WhatsApp Cloud API connected (WHATSAPP_PHONE_NUMBER_ID + WHATSAPP_ACCESS_TOKEN, ₹0/mo platform fee), click Auto-Send All to send 1 combined Image + Caption message directly to each selected number. Without API (Manual Browser Mode), it opens the exact customer chat (no contact picker) with the HD PNG copied for Ctrl+V."],
    flow: "Logo + Product (Auto PNG) → 1080×1080 Poster → Select Customers → 1-Click Combined Image + Caption Send",
    example: "Diwali / Making 25% Off poster with your logo + live 22K rate badge → sent as 1 single Image + Caption WhatsApp bubble to 25 selected customers.",
  },
  {
    title: "Purchases & OCR",
    route: "/showroom/purchases",
    role: "Showroom / Accounts",
    purpose: "Record supplier bullion/jewellery purchases (with optional invoice OCR scan) updating stock and payables.",
    steps: ["Enter supplier, invoice number, items/weights, and GST %.", "Review extracted OCR values if scanning a supplier bill.", "Post entry — auto-syncs into OrnaBooks as a Purchase voucher."],
    flow: "Enter/Scan Bill → Updates Stock & Payables → Auto-creates Purchase Voucher in OrnaBooks",
    example: "Bullion purchase ₹2,00,000 + 3% GST (₹6,000) = ₹2,06,000 → ITC ₹6,000 available in GSTR-3B.",
  },
  {
    title: "POS Billing",
    route: "/showroom/pos",
    role: "Showroom Sales",
    purpose: "Fast barcode- and keyboard-friendly showroom billing with exact GST (CGST 1.5% + SGST 1.5%) and PDF invoice generation.",
    steps: ["Scan barcode or search product SKU.", "Select customer & payment mode (Cash / UPI / Card / Bank).", "Save invoice & download HSN 7113 GST Tax Invoice PDF with QR code & amount-in-words."],
    flow: "Scan Tag → Save Invoice → Prints GST PDF + Reduces Stock + Auto-creates Sales Voucher in OrnaBooks",
    example: "Net 10 g @ ₹7,000 + Making ₹5,000 + Stone ₹2,000 = ₹77,000 taxable + ₹2,310 GST = ₹79,310.00.",
  },
  {
    title: "Sales & Returns",
    route: "/showroom/sales",
    role: "Showroom / Accounts",
    purpose: "Complete invoice history with PDF re-downloads, payment tracking, and authorized sales returns / credit notes.",
    steps: ["Search any invoice number or customer.", "Download duplicate GST Tax Invoice PDF.", "Process returns cleanly via reversal/Credit Note (posted bills are never permanently deleted)."],
    flow: "Find Invoice → Re-download PDF or Return → Updates Net Sales & GST in OrnaBooks",
    example: "Credit Note ₹5,150.00 (incl. ₹150 GST) reduces Net Sales & Output GST automatically.",
  },
  {
    title: "Old Gold & Repairs",
    route: "/showroom/exchange-repairs",
    role: "Showroom",
    purpose: "Manage customer old-gold exchange deductions and jewellery repair/alteration job tickets.",
    steps: ["Record old gold weight, tested purity %, and agreed deduction.", "Track repair intake photo, expected return date, and labour charges.", "Apply exchange credit directly during POS billing."],
    flow: "Intake Old Gold / Repair → Calculates Fine Credit → Applies inside POS Billing",
    example: "Old 22K bangle 8.0 g @ 90% fineness → net exchange credit calculated transparently.",
  },
  {
    title: "Schemes, Memos & Vault",
    route: "/showroom/schemes",
    role: "Showroom / Owner",
    purpose: "11+1 Gold Savings Schemes, Rate Lock Bookings, Customer Approval Memos, and Daily Vault Register.",
    steps: ["Enroll customers in monthly 11+1 gold schemes or lock today's gold rate.", "Issue/track approval memos with return due dates.", "Close daily vault opening/closing metal balance."],
    flow: "Enroll / Issue Memo → Track Monthly Installments & Vault Closing Balance",
    example: "11×₹10,000 monthly scheme + 1 bonus month = ₹1,20,000 maturity redemption value.",
  },
  {
    title: "Enterprise Hub",
    route: "/enterprise",
    role: "Owner / Manager",
    purpose: "Advanced multi-branch tools: e-Invoice records, Sales Targets, Loyalty Points, Vendor Outsourcing, Transfers & RFID Tags.",
    steps: ["Switch between e-Invoice, Targets, Loyalty, Outsourcing, Branch Transfers & RFID tabs.", "Assign monthly salesperson targets and track progress."],
    flow: "Create Transfer / Target → Logs branch inventory movement & staff progress",
    example: "Transfer 12 tagged necklaces from Main Showroom → Airport Branch with full audit trail.",
  },
  {
    title: "Showroom Reports",
    route: "/showroom/reports",
    role: "Owner / Manager / Accounts",
    purpose: "Daily/monthly sales analytics, fast/slow-moving stock, GST breakdown, and exportable CSV reports.",
    steps: ["Choose date range or report category.", "Inspect charts & drill-down tables.", "Export formula-safe CSV for CA review."],
    flow: "Reads Live Sales & Stock → Visual Charts → Export CSV",
    example: "Monthly Net Sales ₹13,37,500 | Best Category: 22K Rings | Output GST ₹40,125.",
  },
  {
    title: "Showroom Rates",
    route: "/showroom/rates",
    role: "Showroom",
    purpose: "Quick showroom-facing live bullion rate board synchronized with /rates.",
    steps: ["Display on counter screen or verify live 24K/22K/18K/Silver rates before quoting customers."],
    flow: "Synced with /rates every 60s → Ready for counter quotes",
    example: "Counter displays live Ahmedabad bullion rates updated automatically every 60s.",
  },
];

const MANUFACTURING_MENUS: MenuItemGuide[] = [
  {
    title: "Workshop Overview",
    route: "/manufacturing",
    role: "Owner / Manager",
    purpose: "Real-time factory dashboard: active job cards, pending pieces, delayed orders, karigar workload & gold recovery.",
    steps: ["Monitor stage distribution and overdue orders at a glance.", "Click any bottleneck card to reassign or inspect."],
    flow: "Aggregates Live Orders, Job Cards & Gold Balances → Flags bottlenecks",
    example: "42 Production Orders | 70 Job Cards | 7 Over-Tolerance Wastage Alerts awaiting Owner review.",
  },
  {
    title: "Raw Materials & Scrap",
    route: "/manufacturing/raw-materials",
    role: "Manufacturing / Inventory",
    purpose: "Tracks raw gold bars, alloys, silver, stones, recovered dust, scrap lots, and refining batches.",
    steps: ["Log incoming bullion/alloy batches with exact purity %.", "Record scrap & dust recovery returned from workshop benches.", "Reconcile refining yield without double-counting WIP."],
    flow: "Log Raw Batch → Available for Job Card Issue → Scrap returns here",
    example: "Raw 24K bar 500.000 g | Recovered scrap pool 18.400 g | Ready for casting.",
  },
  {
    title: "Stone Store (Workshop)",
    route: "/stones",
    role: "Manufacturing / Inventory",
    purpose: "Unified workshop view for certified stones issued to job cards, weighted average cost/ct, and missing stone report.",
    steps: ["Filter by status (Available, On Memo, With Karigar, Set, Lost).", "Check Missing Report tab to see any LOST stone linked to karigar name & job card."],
    flow: "Issue Stone ID to Job → Return Unused / Mark Set / Flag Missing Report",
    example: "60 certified stones | Weighted Avg Cost ₹48,250/ct | Zero unresolved missing stones.",
  },
  {
    title: "3D CAD & Designs",
    route: "/manufacturing/designs",
    role: "Designer / Owner",
    purpose: "Parametric 3D jewellery design studio with interactive viewport, ring dimensions, stone layout, and STL export.",
    steps: ["Choose ring/pendant template and adjust ring size, band width, thickness & stone dimensions.", "Inspect estimated metal weight & wall thickness warnings.", "Save design revisions & export STL for wax/casting."],
    flow: "Adjust Parameters → Preview 3D → Export STL → Link to Production Order",
    example: "Ladies Solitaire Ring Size 12, 2.2 mm band → estimated 3.85 g 18K gold → approved for casting.",
  },
  {
    title: "Production Orders",
    route: "/manufacturing/orders",
    role: "Manufacturing / Owner",
    purpose: "Customer, wholesale, and stock manufacturing orders with target weights, purities, priorities, and due dates.",
    steps: ["Click New Order (e.g. 10 Ladies Rings, 22K, 5 g each).", "Total gold required (50 g) computes automatically.", "Split order into one or more Job Cards assigned to karigars."],
    flow: "Create Order → Computes Gold Req → Split into Job Cards → Assigned to Karigar",
    example: "ORD-014: 10× Ladies Rings @ 5.0 g = 50.0 g 22K required | Priority: URGENT | Due in 5 days.",
  },
  {
    title: "Karigars & Gold Ledger",
    route: "/manufacturing/karigars",
    role: "Manufacturing / Owner",
    purpose: "Complete karigar directory (Making, Setting, Casting, Polishing, etc.) with fine gold balance, KYC & voice onboarding.",
    steps: ["Add karigar manually OR click AI Voice Add Karigar (Gujarati/Hindi/English).", "Set specialization, wastage tolerance %, and max concurrent jobs.", "Issue/receive gold & view printable karigar statements."],
    flow: "Add Karigar → Issue/Receive Fine Gold → Shows Live Balance & OrnaBooks Karigar Hisab",
    example: "48 active karigars | Rameshbhai Patel: Tolerance 2.00% | Issued 100 g → Fine 91.6000 g.",
  },
  {
    title: "Job Cards & Scan",
    route: "/manufacturing/job-cards",
    role: "Manufacturing / Karigar",
    purpose: "Track every batch with unique QR code, gold issued/returned/scrap, exact remaining balance & loss variance.",
    steps: ["Create Job Card from a Production Order and assign karigar.", "Print QR label for tray/worker tracking.", "Record returned jewellery + scrap to compute exact loss % automatically."],
    flow: "Issue Gold → Print QR → Receive Finished + Scrap → Auto Loss % Alert in Gold Hub & OrnaBooks",
    example: "Issued 100 g, Returned 94 g, Scrap 2 g → Loss 4.00% vs 2.00% tolerance → RED Owner Alert.",
  },
  {
    title: "Production Board",
    route: "/manufacturing/board",
    role: "Manufacturing / Karigar",
    purpose: "Visual Kanban stage tracker from CAD → Casting → Filing → Assembly → Setting → Polishing → QC → Completed.",
    steps: ["Review cards grouped by current workshop stage.", "Advance batches stage-by-stage with logged timestamps and operator."],
    flow: "Move Job Stage → Updates Dashboard & Smart Worker Mode live",
    example: "Move JC-009 from Setting → Polishing → Quality Check → Finished Goods.",
  },
  {
    title: "Gold & Profit Hub",
    route: "/manufacturing/intelligence",
    role: "Owner / Manager",
    purpose: "Deterministic Production Profit Simulator & AI Gold Reconciliation to spot non-zero variances and overdue metal.",
    steps: ["Enter metal cost, stone cost, labour, wastage %, and making revenue to simulate order profit before accepting.", "Review flagged gold discrepancies across karigars & job cards."],
    flow: "Simulate Quote Profit → Inspect Non-Zero Gold Variances → Review with Karigar",
    example: "100 g batch, expected 2% loss, actual 4% loss → flags 2.000 g unexplained variance for review.",
  },
  {
    title: "Manufacturing Reports",
    route: "/manufacturing/reports",
    role: "Owner / Manager",
    purpose: "Wastage analysis, karigar aging report, stage cycle times, completed vs pending pieces, and CSV exports.",
    steps: ["Filter by date range or karigar.", "Identify highest loss batches and delayed orders.", "Export CSV reports for monthly audit."],
    flow: "Reads Workshop History → Shows Wastage & Aging → Export CSV",
    example: "Completed 35 batches | Over-tolerance alerts: 7 | Total recovered scrap: 70.000 g.",
  },
  {
    title: "Manufacturing Rates",
    route: "/manufacturing/rates",
    role: "Manufacturing",
    purpose: "Workshop-facing live bullion rate board synchronized automatically with /rates.",
    steps: ["Check live fine gold / 22K / 18K rate before valuing wastage or variance exposure."],
    flow: "Synced with /rates every 60s → Values gold loss in ₹",
    example: "2.000 g gold variance × ₹7,200/g = ₹14,400 financial exposure.",
  },
];

const ACCOUNTS_ADMIN_MENUS: MenuItemGuide[] = [
  {
    title: "OrnaBooks (Tally)",
    route: "/ornabooks",
    role: "Owner / Accountant",
    purpose: "Full double-entry Tally Prime style accounting: Auto-Vouchers, Quick GST Auto-Split, Manual Multi-Line Dr/Cr, Trial Balance, P&L, Balance Sheet, GST GSTR-3B & Tally XML.",
    steps: ["Click Sync Auto-Vouchers to convert POS Sales & Purchases automatically.", "Click New Voucher → choose Quick GST OR Manual Dr/Cr (Tally Style).", "Review Day Book, Trial Balance (Diff ₹0.00), P&L, Balance Sheet, Karigar Hisab & Export Tally XML."],
    flow: "Sync or Enter Voucher → Auto Dr=Cr Check → Updates Trial Balance, P&L, Balance Sheet & GST → Export Tally XML",
    example: "Live Trial Balance: Dr ₹71,69,500.00 = Cr ₹71,69,500.00 (Diff ₹0.00 ✓) | Output GST ₹40,125 − Input ₹26,475 = Payable ₹13,650.",
  },
  {
    title: "Accounts & Audit",
    route: "/accounts",
    role: "Owner / Accountant",
    purpose: "Posted financial & metal ledgers, expense/receipt/payment voucher posting, trial summaries, and immutable audit trail.",
    steps: ["Inspect Metal Ledger (vault/karigar/WIP fine grams) & Financial Ledger.", "Post Expense / Receipt / Payment vouchers.", "Export formula-safe CSV backups & review every user Audit Log entry."],
    flow: "Post Voucher → Appends Immutable Ledger Entry → Appears in Trial Summary & Audit Log",
    example: "Expense Voucher: Showroom Rent ₹25,000 (CASH) — logged immutably with timestamp & actor.",
  },
  {
    title: "Tally Books",
    route: "/tally",
    role: "Owner / Accountant",
    purpose: "Dedicated strict double-entry voucher book (Payment, Receipt, Sales, Purchase) with immutable posted entries.",
    steps: ["Open /tally when enabled for your business.", "Post balanced Payment / Receipt / Sales / Purchase vouchers.", "Inspect default chart of accounts & ledger balances."],
    flow: "Post Balanced Entry → Immutable Voucher Ledger → Chart of Accounts",
    example: "Every saved voucher is immutable — corrections use authorized reversal entries.",
  },
  {
    title: "Hardware & Scales",
    route: "/settings/hardware",
    role: "Owner / Admin",
    purpose: "Configure digital weighing scales (Web Serial baud rates 9600/2400/4800/19200), barcode scanners, and thermal printers.",
    steps: ["Plug in USB/Serial scale and select baud rate.", "Test live raw scale frame stability (ST / US / OL).", "Verify printer format (ZPL / TSPL / Browser PDF)."],
    flow: "Connect Scale → Verify Stable Frame → Used live inside SmartWeigh Tagging",
    example: "Scale sends 'ST,GS,+00012.450g' → parsed as stable 12.450 g hardware reading.",
  },
  {
    title: "Settings & Backups",
    route: "/settings",
    role: "Owner",
    purpose: "Owner Control Center: add staff accounts, set per-user module & tab access, reset passwords, company profile, backups & audit log.",
    steps: ["Create Staff Account (Manager / Accountant / Salesperson / Karigar).", "Toggle Showroom, Workshop, 3D CAD, and Approve Sensitive Actions.", "Manage company backups & view audit history."],
    flow: "Create Staff → Set Allowed Modules → Staff sees only approved menus on login",
    example: "Create Priya Mehta (SALESPERSON) with Showroom Access only — she never sees Workshop or Accounts.",
  },
  {
    title: "License & Editions",
    route: "/settings/license",
    role: "Owner",
    purpose: "Shows installed Ed25519 licence status, expiry, modules, Company ID, Installation ID, read-only copy/download, and install box.",
    steps: ["Click Copy Company & Installation IDs to request activation or renewal.", "Upload or paste your signed .json licence → click Verify and install.", "Once installed, copy/download your signed .json anytime as a backup."],
    flow: "Paste Signed .json → Click Verify & Install → Unlocks purchased modules",
    example: "Status: VALID | Edition: COMPLETE | All Purchased Modules Active.",
  },
  {
    title: "PDF Designer",
    route: "/settings/pdf-designer",
    role: "Owner",
    purpose: "Customize invoice PDF templates, logo, colours, terms, bank details, and signature blocks with live preview.",
    steps: ["Choose invoice template style & customize header/footer/bank details.", "Click Preview PDF to verify layout before saving."],
    flow: "Customize Layout → Save → Applied automatically to all POS Invoice PDFs",
    example: "Branded GST Tax Invoice with HSN 7113, CGST/SGST split, QR code & authorized signatory.",
  },
];

const TABS: Array<{ id: GuideTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "overview", label: "Overview & Flow", icon: Layers },
  { id: "core", label: "Core Menus (7)", icon: Sparkles },
  { id: "showroom", label: "Showroom (13)", icon: ShoppingBag },
  { id: "manufacturing", label: "Manufacturing (11)", icon: Factory },
  { id: "accounts", label: "Accounts & Admin (7)", icon: BookOpen },
  { id: "calculators", label: "Live Calculators", icon: Calculator },
];

const fmtINR = (v: number) =>
  `₹${v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const TRACKING_ROWS: Record<GuideLang, Array<[string, string, string]>> = {
  en: [
    ["Add Gold/Silver Product", "Product Catalogue (/showroom/catalogue)", "POS Billing → SmartWeigh → Dashboard Stock → Showroom Reports"],
    ["Weigh & Print Jewellery Tag", "SmartWeigh Tagging (/smartweigh)", "Barcode/QR Label → Scan directly inside POS Billing → Stock Ledger"],
    ["Add Customer / Supplier", "Customers & Suppliers (/showroom/parties)", "POS Billing → Purchases → Sales History → WhatsApp Stone Finder → OrnaBooks Party Ledger"],
    ["Add Certified Diamond / Stone", "Stone Store (/showroom/stone-store)", "Customer Stone Finder (only if AVAILABLE) → Job Card Issue → OrnaBooks Stone Valuation & Balance Sheet"],
    ["Mark Stone Lost on Job", "Stone Store (/stones)", "Missing Stone Report (with Karigar Name) → OrnaBooks Karigar Hisab → Month-End Checklist"],
    ["Create Customer Sale Bill", "POS Billing (/showroom/pos)", "Sales & Returns (PDF Invoice) → Stock Reduced → OrnaBooks Day Book (Sales Voucher) → Trial Balance → P&L Net Sales → GST Output"],
    ["Add Supplier Purchase Bill", "Purchases & OCR (/showroom/purchases)", "Stock Increased → Payables → OrnaBooks Day Book (Purchase Voucher) → P&L Purchases → GST Input (ITC)"],
    ["Sales Return / Credit Note", "Sales & Returns (/showroom/sales)", "OrnaBooks Day Book → P&L (reduces Net Sales) → GST Summary (reduces Output GST)"],
    ["Old Gold Exchange", "Old Gold & Repairs (/showroom/exchange-repairs)", "POS Billing Deduction → Metal Ledger → Showroom Daily Closing"],
    ["Add Karigar", "Karigars & Gold Ledger (/manufacturing/karigars)", "Job Cards Assignment → Production Board → Gold & Profit Hub → OrnaBooks Karigar Hisab"],
    ["Create Order & Issue Gold", "Production Orders → Job Cards", "Fine Gold deducted from Vault → Added to Karigar Balance → Smart Worker Mode (/worker) & Production Board"],
    ["Complete Job (Return + Scrap)", "Job Cards (/manufacturing/job-cards)", "Loss % Auto-Calculated → If over tolerance: RED Alert in Gold Hub + OrnaBooks Karigar Hisab + Mfg Reports"],
    ["Enter Manual Dr / Cr Voucher", "OrnaBooks → New Voucher (/ornabooks)", "Day Book (expandable Dr/Cr) → Trial Balance (Diff ₹0.00) → P&L → Balance Sheet → GST Summary → Tally XML Export"],
    ["Change / Sync Gold Rate", "Auto every 60s (/rates)", "Top Header Pill (24K | 22K) → Product Catalogue Live Prices → POS Billing → Gold Loss ₹ Exposure"],
    ["Send WhatsApp Offer Poster / Samples", "WhatsApp Marketing (/showroom/marketing) & Catalogue (/showroom/catalogue)", "1080×1080 Branded HD Poster (Auto PNG) → Auto-Send 1 Combined Image + Caption via Meta Cloud API (or exact chat + Ctrl+V in Manual Mode)"],
  ],
  gu: [
    ["સોના/ચાંદીની નવી આઈટમ ઉમેરો", "Product Catalogue (/showroom/catalogue)", "POS Billing → SmartWeigh → Dashboard Stock → Showroom Reports"],
    ["વજન કરીને Barcode/QR ટેગ કાઢો", "SmartWeigh Tagging (/smartweigh)", "Barcode/QR Label → સીધું POS Billing માં સ્કેન → Stock Ledger"],
    ["નવો ગ્રાહક / સપ્લાયર ઉમેરો", "Customers & Suppliers (/showroom/parties)", "POS Billing → Purchases → Sales History → WhatsApp Stone Finder → OrnaBooks Party Ledger"],
    ["સર્ટિફાઇડ હીરો / પથ્થર ઉમેરો", "Stone Store (/showroom/stone-store)", "Customer Stone Finder (ફક્ત AVAILABLE) → Job Card Issue → OrnaBooks Valuation & Balance Sheet"],
    ["કામમાં પથ્થર ખોવાયેલ નોંધો", "Stone Store (/stones)", "Missing Stone Report (કારીગરના નામ સાથે) → OrnaBooks Karigar Hisab → મહિનાના અંતનું Checklist"],
    ["ગ્રાહકનું સેલ બિલ બનાવો", "POS Billing (/showroom/pos)", "Sales & Returns (PDF બિલ) → Stock ઘટે → OrnaBooks Day Book → Trial Balance → P&L Net Sales → GST Output"],
    ["સપ્લાયરનું ખરીદી બિલ ઉમેરો", "Purchases & OCR (/showroom/purchases)", "Stock વધે → Payables → OrnaBooks Day Book (Purchase) → P&L → GST Input (ITC)"],
    ["સેલ્સ રિટર્ન / Credit Note", "Sales & Returns (/showroom/sales)", "OrnaBooks Day Book → P&L (Net Sales ઘટે) → GST Summary (Output GST ઘટે)"],
    ["જૂના સોનાની એક્સચેન્જ એન્ટ્રી", "Old Gold & Repairs (/showroom/exchange-repairs)", "POS Billing માં બાદબાકી → Metal Ledger → Showroom Daily Closing"],
    ["નવો કારીગર ઉમેરો", "Karigars & Gold Ledger (/manufacturing/karigars)", "Job Cards ફાળવણી → Production Board → Gold & Profit Hub → OrnaBooks Karigar Hisab"],
    ["ઓર્ડર બનાવી સોનું આપો", "Production Orders → Job Cards", "Vault માંથી Fine Gold કપાય → કારીગરના ખાતામાં ઉમેરાય → Smart Worker Mode (/worker) માં દેખાય"],
    ["કામ પૂરું (તૈયાર + Scrap પાછું)", "Job Cards (/manufacturing/job-cards)", "Loss % આપોઆપ ગણાય → Tolerance કરતાં વધારે હોય તો લાલ Alert (Gold Hub + OrnaBooks)"],
    ["Manual Dr / Cr વાઉચર એન્ટ્રી", "OrnaBooks → New Voucher (/ornabooks)", "Day Book (Dr/Cr વિગત) → Trial Balance (Diff ₹0.00) → P&L → Balance Sheet → GST → Tally XML"],
    ["સોનાનો ભાવ બદલો / Sync", "આપોઆપ દર 60 સેકન્ડે (/rates)", "ઉપરનું Pill (24K | 22K) → Catalogue લાઈવ ભાવ → POS Billing → Gold Loss ₹ ગણતરી"],
    ["WhatsApp Offer Poster / Samples મોકલો", "WhatsApp Marketing (/showroom/marketing) & Catalogue (/showroom/catalogue)", "1080×1080 HD પોસ્ટર (Auto PNG) → Meta Cloud API થી 1 જ Image + Caption message (અથવા Manual Mode માં exact chat + Ctrl+V)"],
  ],
  hi: [
    ["सोना/चांदी का नया प्रोडक्ट जोड़ें", "Product Catalogue (/showroom/catalogue)", "POS Billing → SmartWeigh → Dashboard Stock → Showroom Reports"],
    ["वजन कर Barcode/QR टैग प्रिंट करें", "SmartWeigh Tagging (/smartweigh)", "Barcode/QR Label → सीधे POS Billing में स्कैन → Stock Ledger"],
    ["नया ग्राहक / सप्लायर जोड़ें", "Customers & Suppliers (/showroom/parties)", "POS Billing → Purchases → Sales History → WhatsApp Stone Finder → OrnaBooks Party Ledger"],
    ["सर्टिफाइड डायमंड / स्टोन जोड़ें", "Stone Store (/showroom/stone-store)", "Customer Stone Finder (केवल AVAILABLE) → Job Card Issue → OrnaBooks Valuation & Balance Sheet"],
    ["काम में खोया स्टोन दर्ज करें", "Stone Store (/stones)", "Missing Stone Report (कारीगर नाम सहित) → OrnaBooks Karigar Hisab → माह-अंत Checklist"],
    ["ग्राहक का सेल बिल बनाएं", "POS Billing (/showroom/pos)", "Sales & Returns (PDF बिल) → Stock कम → OrnaBooks Day Book → Trial Balance → P&L → GST Output"],
    ["सप्लायर का खरीद बिल जोड़ें", "Purchases & OCR (/showroom/purchases)", "Stock बढ़ा → Payables → OrnaBooks Day Book → P&L → GST Input (ITC)"],
    ["सेल्स रिटर्न / Credit Note", "Sales & Returns (/showroom/sales)", "OrnaBooks Day Book → P&L (Net Sales कम) → GST Summary (Output GST कम)"],
    ["पुराने सोने की एक्सचेंज एंट्री", "Old Gold & Repairs (/showroom/exchange-repairs)", "POS Billing कटौती → Metal Ledger → Showroom Daily Closing"],
    ["नया कारीगर जोड़ें", "Karigars & Gold Ledger (/manufacturing/karigars)", "Job Cards असाइन → Production Board → Gold & Profit Hub → OrnaBooks Karigar Hisab"],
    ["ऑर्डर बनाकर सोना दें", "Production Orders → Job Cards", "Vault से Fine Gold कटा → कारीगर खाते में जुड़ा → Smart Worker Mode (/worker) में दिखा"],
    ["काम पूरा (तैयार + Scrap वापस)", "Job Cards (/manufacturing/job-cards)", "Loss % स्वतः गणना → Tolerance से अधिक होने पर लाल Alert (Gold Hub + OrnaBooks)"],
    ["Manual Dr / Cr वाउचर एंट्री", "OrnaBooks → New Voucher (/ornabooks)", "Day Book (Dr/Cr) → Trial Balance (Diff ₹0.00) → P&L → Balance Sheet → GST → Tally XML"],
    ["सोने का भाव बदलें / Sync", "स्वतः हर 60 सेकंड (/rates)", "ऊपर Pill (24K | 22K) → Catalogue लाइव भाव → POS Billing → Gold Loss ₹ गणना"],
    ["WhatsApp Offer Poster / Samples भेजें", "WhatsApp Marketing (/showroom/marketing) & Catalogue (/showroom/catalogue)", "1080×1080 HD पोस्टर (Auto PNG) → Meta Cloud API से 1 ही Image + Caption message (या Manual Mode में exact chat + Ctrl+V)"],
  ],
};

const CALC_LABELS: Record<GuideLang, {
  netWt: string; rate: string; wastage: string; mcType: string; mcVal: string; stone: string;
  metalVal: string; making: string; stoneCh: string; taxable: string; grandTotal: string;
  issued: string; purity: string; returned: string; scrap: string; tol: string;
  fineIssued: string; actualLoss: string; actualLossPct: string; footer: string;
  flowLbl: string; exLbl: string;
}> = {
  en: {
    netWt: "Net Gold Weight (g)", rate: "Gold Rate (₹ / g)", wastage: "Wastage (%)", mcType: "Making Charge Type", mcVal: "Making Value", stone: "Stone Charges (₹)",
    metalVal: "Metal Value", making: "Making Charge", stoneCh: "Stone Charges", taxable: "Taxable Amount", grandTotal: "Grand Total",
    issued: "Issued Gold (g)", purity: "Purity (%)", returned: "Returned Jewellery (g)", scrap: "Scrap Returned (g)", tol: "Allowed Wastage Tolerance (%)",
    fineIssued: "Fine Gold Issued", actualLoss: "Actual Loss Weight", actualLossPct: "Actual Loss %",
    footer: "OrnaOS Complete A-to-Z Guide (38/38 Menus Covered) • Nexovio Digital Solutions • Unlisted Shareable Link",
    flowLbl: "Flow: ", exLbl: "Example / Demo: ",
  },
  gu: {
    netWt: "નેટ સોનાનું વજન (g)", rate: "સોનાનો ભાવ (₹ / g)", wastage: "ઘટ / વેસ્ટેજ (%)", mcType: "મેકિંગ ચાર્જ પ્રકાર", mcVal: "મેકિંગ રકમ", stone: "પથ્થરનો ચાર્જ (₹)",
    metalVal: "સોનાની કિંમત", making: "મેકિંગ ચાર્જ", stoneCh: "પથ્થરનો ચાર્જ", taxable: "ટેક્સેબલ રકમ", grandTotal: "કુલ રકમ (Total)",
    issued: "આપેલું સોનું (g)", purity: "શુદ્ધતા / ટચ (%)", returned: "પાછું આવેલું દાગીનું (g)", scrap: "પાછું આવેલું ભંગાર/Scrap (g)", tol: "મંજૂર Loss Tolerance (%)",
    fineIssued: "આપેલું શુદ્ધ સોનું (Fine)", actualLoss: "ખરેખર Loss વજન", actualLossPct: "ખરેખર Loss %",
    footer: "OrnaOS સંપૂર્ણ A-to-Z ગાઈડ (બધા 38 મેનૂ) • Nexovio Digital Solutions • ખાનગી શેર લિંક",
    flowLbl: "ફ્લો: ", exLbl: "ઉદાહરણ / ડેમો: ",
  },
  hi: {
    netWt: "नेट सोने का वजन (g)", rate: "सोने का भाव (₹ / g)", wastage: "वेस्टेज (%)", mcType: "मेकिंग चार्ज प्रकार", mcVal: "मेकिंग राशि", stone: "स्टोन चार्ज (₹)",
    metalVal: "सोने का मूल्य", making: "मेकिंग चार्ज", stoneCh: "स्टोन चार्ज", taxable: "टैक्सेबल राशि", grandTotal: "कुल राशि (Total)",
    issued: "दिया गया सोना (g)", purity: "शुद्धता (%)", returned: "वापस आया आभूषण (g)", scrap: "वापस आया स्क्रैप (g)", tol: "अनुमत Loss Tolerance (%)",
    fineIssued: "दिया गया शुद्ध सोना (Fine)", actualLoss: "वास्तविक Loss वजन", actualLossPct: "वास्तविक Loss %",
    footer: "OrnaOS संपूर्ण A-to-Z गाइड (सभी 38 मेनू) • Nexovio Digital Solutions • अनलिस्टेड लिंक",
    flowLbl: "फ्लो: ", exLbl: "उदाहरण / डेमो: ",
  },
};

function MenuCardGrid({ items, query, lang }: { items: MenuItemGuide[]; query: string; lang: GuideLang }) {
  const cl = CALC_LABELS[lang];
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.title.toLowerCase().includes(q) ||
        i.route.toLowerCase().includes(q) ||
        i.purpose.toLowerCase().includes(q) ||
        i.example.toLowerCase().includes(q),
    );
  }, [items, query]);

  if (filtered.length === 0) {
    return <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-400">No menus match &ldquo;{query}&rdquo;.</p>;
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {filtered.map((m) => (
        <article key={m.route + m.title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 hover:border-indigo-200 transition-colors">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">{m.title}</h3>
              <code className="mt-0.5 inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono text-indigo-700">
                {m.route}
              </code>
            </div>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
              m.role.includes("SUPERADMIN")
                ? "bg-red-50 text-red-700 border-red-200"
                : "bg-slate-50 text-slate-600 border-slate-200"
            }`}>
              {m.role}
            </span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">{m.purpose}</p>
          <ol className="list-decimal pl-4 space-y-1 text-[11px] text-slate-700">
            {m.steps.map((s, idx) => (
              <li key={idx}>{s}</li>
            ))}
          </ol>
          <div className="rounded-lg border border-indigo-200/70 bg-indigo-50/50 px-3 py-1.5 text-[11px] text-indigo-900">
            <span className="font-semibold text-[#4F46E5]">{cl.flowLbl}</span>
            {m.flow}
          </div>
          <div className="rounded-lg border border-amber-200/80 bg-amber-50/50 px-3 py-2 text-[11px] text-slate-800">
            <span className="font-semibold text-[#967332]">{cl.exLbl}</span>
            {m.example}
          </div>
        </article>
      ))}
    </div>
  );
}

export default function OrnaOSPublicGuidePage() {
  const [tab, setTab] = useState<GuideTab>("overview");
  const [lang, setLang] = useState<GuideLang>("en");
  const [query, setQuery] = useState("");
  const ui = UI_TEXT[lang];
  const cl = CALC_LABELS[lang];

  // Interactive Jewellery Price & GST Calculator
  const [netWt, setNetWt] = useState("10.000");
  const [ratePerG, setRatePerG] = useState("7000");
  const [wastagePct, setWastagePct] = useState("0");
  const [mcType, setMcType] = useState<"PER_GRAM" | "FIXED" | "PERCENTAGE">("PER_GRAM");
  const [mcVal, setMcVal] = useState("500");
  const [stoneCharge, setStoneCharge] = useState("2000");

  const nw = Math.max(0, Number(netWt || 0));
  const rg = Math.max(0, Number(ratePerG || 0));
  const wp = Math.max(0, Number(wastagePct || 0));
  const mv = nw * (1 + wp / 100) * rg;
  const mc = mcType === "PER_GRAM" ? nw * Number(mcVal || 0) : mcType === "FIXED" ? Number(mcVal || 0) : (mv * Number(mcVal || 0)) / 100;
  const sc = Math.max(0, Number(stoneCharge || 0));
  const taxable = mv + mc + sc;
  const gst = taxable * 0.03;
  const cgst = gst / 2;
  const sgst = gst - cgst;
  const grandTotal = taxable + gst;

  // Interactive Karigar Gold Loss % Calculator
  const [issuedG, setIssuedG] = useState("100");
  const [purityPct, setPurityPct] = useState("91.6");
  const [returnedG, setReturnedG] = useState("96");
  const [scrapG, setScrapG] = useState("2");
  const [tolPct, setTolPct] = useState("3");

  const ig = Math.max(0, Number(issuedG || 0));
  const pur = Math.max(0, Number(purityPct || 0));
  const ret = Math.max(0, Number(returnedG || 0));
  const scr = Math.max(0, Number(scrapG || 0));
  const tol = Math.max(0, Number(tolPct || 0));
  const fineIssued = (ig * pur) / 100;
  const lossG = ig - ret - scr;
  const lossPct = ig > 0 ? (lossG / ig) * 100 : 0;
  const overTol = lossPct > tol && lossG > 0;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#4F46E5] text-white shadow-sm">
              <Gem className="h-5 w-5 text-[#F5E1B8]" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-900">{ui.pageTitle}</h1>
              <p className="text-[11px] text-slate-500">{ui.pageSubtitle}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
              {([["en", "EN"], ["gu", "ગુજ"], ["hi", "हिं"]] as Array<[GuideLang, string]>).map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer transition-colors ${
                    lang === code ? "bg-white text-[#4F46E5] shadow-2xs" : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-medium text-emerald-700">
              <Lock className="h-3 w-3" /> {ui.privacyBadge}
            </span>
          </div>
        </div>

        <div className="mx-auto max-w-6xl px-4 pb-2.5 overflow-x-auto">
          <nav className="flex gap-1.5 min-w-max">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTab(t.id);
                    setQuery("");
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                    active ? "bg-[#4F46E5] text-white shadow-xs" : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {ui.tabLabels[t.id]}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 pb-16">
        {/* Search Bar on all Menu Tabs */}
        {["core", "showroom", "manufacturing", "accounts"].includes(tab) && (
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={ui.searchPlaceholder}
              className="w-full h-9 rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-xs focus:border-[#4F46E5] focus:outline-none"
            />
          </div>
        )}

        {tab === "overview" && (
          <div className="space-y-6">
            <section className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-white to-indigo-50/60 p-6 shadow-xs space-y-4">
              <span className="inline-flex rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-semibold text-[#4F46E5]">
                {ui.heroBadge}
              </span>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                {ui.heroTitle}
              </h2>
              <p className="max-w-3xl text-sm text-slate-600">{ui.heroDesc}</p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl border border-amber-200 bg-white p-4">
                  <p className="font-bold text-[#967332]">{ui.ownerTitle}</p>
                  <p className="mt-1 text-slate-600">{ui.ownerDesc}</p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-white p-4">
                  <p className="font-bold text-emerald-700">{ui.staffTitle}</p>
                  <p className="mt-1 text-slate-600">{ui.staffDesc}</p>
                </div>
              </div>
            </section>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="border-b border-slate-100 px-4 py-3">
                  <h3 className="text-sm font-bold">1. Owner Control Center &amp; Staff Creation</h3>
                  <p className="text-[11px] text-slate-500">All emails, passwords, company &amp; personal names blurred.</p>
                </div>
                <img src="/guide/02_owner_settings_annotated.png" alt="Owner Control Center" className="w-full h-auto" />
              </article>
              <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="border-b border-slate-100 px-4 py-3">
                  <h3 className="text-sm font-bold">2. Licence Activation (Ed25519 .json)</h3>
                  <p className="text-[11px] text-slate-500">Company &amp; Installation IDs blurred for privacy.</p>
                </div>
                <img src="/guide/03_license_page_annotated.png" alt="Licence activation" className="w-full h-auto" />
              </article>
              <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="border-b border-slate-100 px-4 py-3">
                  <h3 className="text-sm font-bold">3. Workflow Left Sidebar (All Menus in Order)</h3>
                  <p className="text-[11px] text-slate-500">Company &amp; user names blurred for privacy.</p>
                </div>
                <img src="/guide/04_sidebar_workflow_annotated.png" alt="OrnaOS workflow sidebar" className="w-full h-auto" />
              </article>
              <article className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
                <div className="border-b border-slate-100 px-4 py-3">
                  <h3 className="text-sm font-bold">4. Jewellery Vision &amp; Printed Tag Reader</h3>
                  <p className="text-[11px] text-slate-500">Rejects humans/blurry shots, detects Bracelet vs Bangle &amp; printed weight.</p>
                </div>
                <img src="/guide/05_vision_studio_annotated.png" alt="OrnaOS vision studio" className="w-full h-auto" />
              </article>
            </div>

            {/* Easy Gujarati + English Quick Action Cards */}
            <section className="rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50/70 to-white p-6 shadow-xs space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">{ui.quickTitle}</h3>
                <p className="text-xs text-slate-600 mt-0.5">{ui.quickSub}</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                {ui.quickCards.map((c) => (
                  <button
                    key={c.q}
                    type="button"
                    onClick={() => setTab(c.target)}
                    className="rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-[#4F46E5] hover:shadow-xs transition-all cursor-pointer space-y-1.5"
                  >
                    <p className="font-bold text-slate-900 leading-snug">{c.q}</p>
                    <p className="text-[11px] font-semibold text-[#4F46E5]">→ {c.menu}</p>
                    <p className="text-[11px] text-slate-500 leading-snug">{c.where}</p>
                  </button>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">{ui.mapTitle}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{ui.mapSub}</p>
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-3 py-2.5 text-left">{ui.thAction}</th>
                      <th className="px-3 py-2.5 text-left">{ui.thEntry}</th>
                      <th className="px-3 py-2.5 text-left">{ui.thWhere}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {TRACKING_ROWS[lang].map(([action, entry, where]) => (
                      <tr key={action} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5 font-semibold text-slate-900">{action}</td>
                        <td className="px-3 py-2.5 text-[#4F46E5] font-medium">{entry}</td>
                        <td className="px-3 py-2.5 text-slate-700">{where}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-4 text-xs text-indigo-900 flex items-start gap-2.5">
              <Mic className="h-4 w-4 text-[#4F46E5] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">AI Voice Assistant Examples (Gujarati / Hindi / English)</p>
                <p className="mt-1 text-indigo-800">
                  &ldquo;નવો કારીગર સુરેશભાઈ સોની મોબાઈલ 9898112233&rdquo; &nbsp;•&nbsp;
                  &ldquo;Which karigar has my gold pending?&rdquo; &nbsp;•&nbsp;
                  &ldquo;આજનો સોનાનો ભાવ શું છે?&rdquo;
                </p>
              </div>
            </div>
          </div>
        )}

        {tab === "core" && <MenuCardGrid items={CORE_MENUS} query={query} lang={lang} />}
        {tab === "showroom" && <MenuCardGrid items={SHOWROOM_MENUS} query={query} lang={lang} />}
        {tab === "manufacturing" && <MenuCardGrid items={MANUFACTURING_MENUS} query={query} lang={lang} />}
        {tab === "accounts" && <MenuCardGrid items={ACCOUNTS_ADMIN_MENUS} query={query} lang={lang} />}

        {tab === "calculators" && (
          <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">{ui.calc1Title}</h2>
                <p className="text-xs text-slate-500">Exact formula: Metal + Making + Stone + 3% GST (CGST 1.5% + SGST 1.5%).</p>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="space-y-1"><span className="font-medium text-slate-700">{cl.netWt}</span><input type="number" step="0.001" value={netWt} onChange={(e) => setNetWt(e.target.value)} className="w-full h-9 rounded-lg border border-slate-300 px-2.5 tabular-nums" /></label>
                <label className="space-y-1"><span className="font-medium text-slate-700">{cl.rate}</span><input type="number" value={ratePerG} onChange={(e) => setRatePerG(e.target.value)} className="w-full h-9 rounded-lg border border-slate-300 px-2.5 tabular-nums" /></label>
                <label className="space-y-1"><span className="font-medium text-slate-700">{cl.wastage}</span><input type="number" step="0.1" value={wastagePct} onChange={(e) => setWastagePct(e.target.value)} className="w-full h-9 rounded-lg border border-slate-300 px-2.5 tabular-nums" /></label>
                <label className="space-y-1">
                  <span className="font-medium text-slate-700">{cl.mcType}</span>
                  <select value={mcType} onChange={(e) => setMcType(e.target.value as typeof mcType)} className="w-full h-9 rounded-lg border border-slate-300 px-2 bg-white">
                    <option value="PER_GRAM">Per Gram (₹/g)</option>
                    <option value="FIXED">Fixed (₹)</option>
                    <option value="PERCENTAGE">Percentage (%)</option>
                  </select>
                </label>
                <label className="space-y-1"><span className="font-medium text-slate-700">{cl.mcVal}</span><input type="number" value={mcVal} onChange={(e) => setMcVal(e.target.value)} className="w-full h-9 rounded-lg border border-slate-300 px-2.5 tabular-nums" /></label>
                <label className="space-y-1"><span className="font-medium text-slate-700">{cl.stone}</span><input type="number" value={stoneCharge} onChange={(e) => setStoneCharge(e.target.value)} className="w-full h-9 rounded-lg border border-slate-300 px-2.5 tabular-nums" /></label>
              </div>
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-1.5 text-xs tabular-nums">
                <div className="flex justify-between"><span>{cl.metalVal}</span><span className="font-medium">{fmtINR(mv)}</span></div>
                <div className="flex justify-between"><span>{cl.making}</span><span className="font-medium">{fmtINR(mc)}</span></div>
                <div className="flex justify-between"><span>{cl.stoneCh}</span><span className="font-medium">{fmtINR(sc)}</span></div>
                <div className="flex justify-between border-t border-indigo-200 pt-1.5 font-semibold"><span>{cl.taxable}</span><span>{fmtINR(taxable)}</span></div>
                <div className="flex justify-between text-slate-600"><span>CGST (1.5%)</span><span>{fmtINR(cgst)}</span></div>
                <div className="flex justify-between text-slate-600"><span>SGST (1.5%)</span><span>{fmtINR(sgst)}</span></div>
                <div className="flex justify-between border-t border-indigo-300 pt-2 text-base font-bold text-[#4F46E5]"><span>{cl.grandTotal}</span><span>{fmtINR(grandTotal)}</span></div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">{ui.calc2Title}</h2>
                <p className="text-xs text-slate-500">Formula: Loss % = (Issued − Returned − Scrap) ÷ Issued × 100.</p>
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <label className="space-y-1"><span className="font-medium text-slate-700">{cl.issued}</span><input type="number" step="0.01" value={issuedG} onChange={(e) => setIssuedG(e.target.value)} className="w-full h-9 rounded-lg border border-slate-300 px-2.5 tabular-nums" /></label>
                <label className="space-y-1"><span className="font-medium text-slate-700">{cl.purity}</span><input type="number" step="0.1" value={purityPct} onChange={(e) => setPurityPct(e.target.value)} className="w-full h-9 rounded-lg border border-slate-300 px-2.5 tabular-nums" /></label>
                <label className="space-y-1"><span className="font-medium text-slate-700">{cl.returned}</span><input type="number" step="0.01" value={returnedG} onChange={(e) => setReturnedG(e.target.value)} className="w-full h-9 rounded-lg border border-slate-300 px-2.5 tabular-nums" /></label>
                <label className="space-y-1"><span className="font-medium text-slate-700">{cl.scrap}</span><input type="number" step="0.01" value={scrapG} onChange={(e) => setScrapG(e.target.value)} className="w-full h-9 rounded-lg border border-slate-300 px-2.5 tabular-nums" /></label>
                <label className="col-span-2 space-y-1"><span className="font-medium text-slate-700">{cl.tol}</span><input type="number" step="0.1" value={tolPct} onChange={(e) => setTolPct(e.target.value)} className="w-full h-9 rounded-lg border border-slate-300 px-2.5 tabular-nums" /></label>
              </div>
              <div className={`rounded-xl border p-4 space-y-2 text-xs tabular-nums ${overTol ? "border-rose-200 bg-rose-50/70" : "border-emerald-200 bg-emerald-50/70"}`}>
                <div className="flex justify-between"><span>{cl.fineIssued}</span><span className="font-bold text-[#967332]">{fineIssued.toFixed(4)} g</span></div>
                <div className="flex justify-between"><span>{cl.actualLoss}</span><span className="font-semibold">{lossG.toFixed(4)} g</span></div>
                <div className="flex justify-between text-base font-bold pt-1 border-t border-slate-200/70">
                  <span>{cl.actualLossPct}</span>
                  <span className={overTol ? "text-rose-700" : "text-emerald-700"}>{lossPct.toFixed(2)}% (Tol {tol.toFixed(2)}%)</span>
                </div>
                <div className="h-2 w-full rounded-full bg-white overflow-hidden">
                  <div className={`h-full rounded-full transition-all ${overTol ? "bg-rose-500" : "bg-emerald-500"}`} style={{ width: `${Math.min(100, Math.max(0, (lossPct / Math.max(0.1, tol * 1.5)) * 100))}%` }} />
                </div>
                <p className={`flex items-center gap-1.5 font-semibold pt-1 ${overTol ? "text-rose-700" : "text-emerald-700"}`}>
                  {overTol ? <AlertTriangle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                  {overTol ? ui.overTolMsg : ui.withinTolMsg}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
            <div>
              <h2 className="text-base font-bold text-slate-900">Complete Formula &amp; Diff Troubleshooting Training (ગુજરાતી + English)</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Every ledger in OrnaOS uses exact Decimal.js math in Fine Gold (24K). Use this quick reference whenever a number, diff, or error appears.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 space-y-1.5">
                <p className="font-bold text-amber-900">1. Gross Weight vs Fine Gold (શુદ્ધ સોનું)</p>
                <p className="font-mono text-[11px] bg-white border border-amber-200/70 rounded px-2 py-1">Fine (g) = Gross (g) × Purity % ÷ 100</p>
                <p className="text-slate-700">Example: <b>0.990 g</b> entered at <b>22K (91.6%)</b> = <b>0.9068 g Fine</b> (remaining 0.084 g!). To clear 0.990 g Fine exactly, pick <b>24K (999)</b> or enter <b>1.081 g @ 22K</b>.</p>
              </div>

              <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-1.5">
                <p className="font-bold text-indigo-900">2. Showroom POS Billing &amp; GST</p>
                <p className="font-mono text-[11px] bg-white border border-indigo-200/70 rounded px-2 py-1">Total = (Metal + Making + Stone) + 3% GST</p>
                <p className="text-slate-700">Example: 8g 22K @ ₹11,670 + ₹500/g making = ₹97,360 taxable + ₹2,920.80 GST (1.5% CGST + 1.5% SGST) = <b>₹1,00,280.80</b>.</p>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-1.5">
                <p className="font-bold text-emerald-900">3. Karigar Gold Hisab &amp; No-Negative Rule</p>
                <p className="font-mono text-[11px] bg-white border border-emerald-200/70 rounded px-2 py-1">Pending = Issued (IN) − Returned (OUT) − Scrap</p>
                <p className="text-slate-700">Server blocks any OUT entry that would push Pending Balance below <b>0.000 g</b>. Click any blinking <b>Check Diff</b> badge to open the guided explainer &amp; 1-click Sync.</p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
                <p className="font-bold text-slate-900">4. Schemes (11+1) &amp; Raw Material Vault</p>
                <p className="font-mono text-[11px] bg-white border border-slate-200 rounded px-2 py-1">Maturity = (Monthly × Duration) + Bonus</p>
                <p className="text-slate-700">In Raw Materials: <b>GRAM</b> items use live metal rate/g, while <b>PIECE / CARAT</b> items always use <b>avgCostPerUnit</b> (never multiplied by 22K rate).</p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-left text-slate-500">
                    <th className="py-2 pr-3 font-semibold">Alert / Error</th>
                    <th className="py-2 pr-3 font-semibold">Where to Go</th>
                    <th className="py-2 font-semibold">How to Fix</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  <tr>
                    <td className="py-2 pr-3 font-semibold text-amber-800">Blinking Check Diff</td>
                    <td className="py-2 pr-3 font-mono text-[11px]">/manufacturing/karigars</td>
                    <td className="py-2">Click the blinking badge → <b>Sync Balance from Ledger</b> (or jump to highlighted form)</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 font-semibold text-red-700">Cannot receive X g fine</td>
                    <td className="py-2 pr-3 font-mono text-[11px]">/manufacturing/karigars</td>
                    <td className="py-2">Enter weight ≤ maximum allowed shown in error (or switch purity to 24K)</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 font-semibold text-red-700">SHORTAGE (Red Card)</td>
                    <td className="py-2 pr-3 font-mono text-[11px]">/gold-intelligence</td>
                    <td className="py-2">Check missing opening stock, supplier purchase, or return entry</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 font-semibold text-slate-900">Trial Balance Diff Found</td>
                    <td className="py-2 pr-3 font-mono text-[11px]">/ornabooks</td>
                    <td className="py-2">Review Day Book &amp; unapproved vouchers so Dr = Cr</td>
                  </tr>
                  <tr>
                    <td className="py-2 pr-3 font-semibold text-slate-900">Clean Close BLOCKED</td>
                    <td className="py-2 pr-3 font-mono text-[11px]">/movement-control</td>
                    <td className="py-2">Scan/close open tray or handover obligations</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Menu-by-Menu & Tab-by-Tab Exact Calculation Breakdown */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5">
            <div>
              <h2 className="text-base font-bold text-slate-900">Menu-by-Menu &amp; Tab-by-Tab Calculation Guide (દરેક મેનુનું Step-by-Step કેલ્ક્યુલેશન)</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Every single formula below matches the exact production TypeScript / Decimal.js engine used across OrnaOS.
              </p>
            </div>

            {[
              {
                section: "CORE MODULES",
                color: "border-indigo-200 bg-indigo-50/40",
                items: [
                  {
                    menu: "Dashboard (/)",
                    formula: "Today's Sales = Σ(grandTotal where soldAt ≥ 00:00) • Active Job Cards = count(currentStage ≠ COMPLETED) • Karigar Fine Gold = Σ(Karigar.goldBalanceFineG) • Exposure (₹) = Fine Gold × Live 24K Rate/g",
                    example: "Example: 51 active jobs, 1180.9236 g fine × ₹12,600/g = ₹1,48,79,637.36 exposure.",
                  },
                  {
                    menu: "Gold & Silver Rates (/rates)",
                    formula: "22K = 24K × 0.916 • 18K = 24K × 0.750 • 14K = 24K × 0.585 • All Showroom & Workshop pages pull the latest rate automatically.",
                    example: "Example: If 24K = ₹12,600/g → 22K ≈ ₹11,542/g, 18K ≈ ₹9,450/g, 14K ≈ ₹7,371/g.",
                  },
                  {
                    menu: "SmartWeigh (/smartweigh)",
                    formula: "Net Metal (g) = Stable Scale Gross (g) − Tare (g) − Stone Weight (g) • Fine (g) = Net Metal × Purity % ÷ 100",
                    example: "Example: 12.500 g gross − 0.400 g stone = 12.100 g net @ 91.6% = 11.0836 g fine.",
                  },
                  {
                    menu: "Movement Control (/movement-control)",
                    formula: "Clean Close = READY only when Open Obligations = 0 AND Untracked Active SKUs = 0 • Every SKU created auto-logs an OPENING MovementEvent.",
                    example: "Example: Moving a piece Vault → Tray → Counter creates and closes custody obligations atomically.",
                  },
                  {
                    menu: "Gold Intelligence (/gold-intelligence)",
                    formula: "Net Fine Balance (per scope) = Σ(IN fine) − Σ(OUT fine) • Negative balance = SHORTAGE (red) • Showroom-only Owners see ONLY Showroom Stock & Old Gold.",
                    example: "Example: IN 1.547 g − OUT 0.000 g = +1.5470 g fine (OK). IN 0.000 g − OUT 100.902 g = -100.9020 g (SHORTAGE).",
                  },
                ],
              },
              {
                section: "SHOWROOM MODULES",
                color: "border-amber-200 bg-amber-50/40",
                items: [
                  {
                    menu: "Customers, Suppliers & Payments (/showroom/parties)",
                    formula: "Customer Payment (IN): balanceDue = balanceDue − amount • Supplier Payment (OUT): balancePayable = balancePayable − amount • Custom Price Rules preview uses live rate ± rateAdjustmentPerGram, makingDiscountPct, makingOverride, wastageOverridePct & gstOverridePct.",
                    example: "Example: 10g 22K @ ₹11,550 (−₹100/g = ₹11,450), Wastage 5% (10.5g × ₹11,450 = ₹1,20,225) + Making ₹500/g (−20% = ₹4,000) + 3% GST (₹3,726.75) = ₹1,27,951.75.",
                  },
                  {
                    menu: "Product Catalogue (/showroom/catalogue) & Fast POS (/showroom/pos)",
                    formula: "Effective Wt = Net Wt × (1 + Wastage% ÷ 100) • Metal = Effective Wt × Rate/g • Making = PER_GRAM | FIXED | PERCENTAGE • Taxable = Metal + Making + Stone • CGST = Taxable × 1.5%, SGST = Taxable × 1.5% • Total = Taxable + CGST + SGST.",
                    example: "Example: 8g 22K @ ₹11,670 (₹93,360) + Making ₹500/g (₹4,000) + 3% GST (₹2,920.80) = ₹1,00,280.80.",
                  },
                  {
                    menu: "Purchases & OCR (/showroom/purchases)",
                    formula: "Total = (Net Wt × Live Rate/g × Qty) + Making Charge + GST • Default rate auto-fills from live 22K rate.",
                    example: "Example: 10g × ₹11,550 + ₹2,500 making = ₹1,18,000.00 (plus GST if entered).",
                  },
                  {
                    menu: "Sales & Returns (/showroom/sales)",
                    formula: "Balance Due = Grand Total − Paid Amount • Return adjusts refundAmount & optional restock • WhatsApp invoice link uses exact 2-decimal INR.",
                    example: "Example: Grand Total ₹1,45,477.20 − Paid ₹0.00 = Due ₹1,45,477.20.",
                  },
                  {
                    menu: "Old Gold & Repairs (/showroom/exchange-repairs)",
                    formula: "Old Gold: Net Purity % = Melted Purity % − Deduction % (0–100 strictly enforced) • Fine = Gross × Net Purity% ÷ 100 • Credit = Fine × Live 24K Rate/g • Custom Order Estimate = targetWeightG × qty × Live Rate/g.",
                    example: "Example: 10g old gold, 91.6% purity − 2% deduction = 89.6% → 8.9600 g fine × ₹12,600 = ₹1,12,896.00 credit.",
                  },
                  {
                    menu: "Schemes, Rate Lock, Memos & Vault (/showroom/schemes)",
                    formula: "11+1 Scheme: Total Paid = Monthly × Paid Months • Remaining = (Monthly × Duration) − Total Paid • Bonus = Monthly × Bonus Months • Maturity = (Monthly × Duration) + Bonus • Rate Lock: Total = Weight × Locked Rate, Due = Total − Advance.",
                    example: "Example: ₹20,000 × 11 months = ₹2,20,000 + ₹20,000 bonus = ₹2,40,000.00 Maturity.",
                  },
                  {
                    menu: "Stone Store (/showroom/stone-store & /stones)",
                    formula: "Avg Cost/Carat = Total Inventory Cost (₹) ÷ Total Carats (ct).",
                    example: "Example: ₹9,75,000 ÷ 31.5000 ct = ₹30,952.38/ct.",
                  },
                  {
                    menu: "Showroom Reports (/showroom/reports) & Enterprise (/enterprise)",
                    formula: "Total Billing = Σ(SaleInvoice.grandTotal) • Total GST = Σ(SaleInvoice.gstAmount) • Commission = Achieved × % + Flat + Bonus (if target met).",
                    example: "Example: 71 bills = ₹1,12,40,061.49 total billing, GST ₹3,27,380.49 (CGST ₹1,63,690.25 + SGST ₹1,63,690.24).",
                  },
                ],
              },
              {
                section: "MANUFACTURING & WORKSHOP MODULES",
                color: "border-emerald-200 bg-emerald-50/40",
                items: [
                  {
                    menu: "Karigars & Metal Ledger (/manufacturing/karigars)",
                    formula: "ALL-time Fine Totals: Gold Issued = Σ(IN fine) • Returned = Σ(OUT fine, non-scrap) • Scrap = Σ(SCRAP fine) • Expected Pending = Issued − Returned − Scrap • Diff = Cached Balance − Expected Pending • Strict rule: OUT cannot exceed Pending Balance (400 Error if negative).",
                    example: "Example: 0.990 g entered @ 22K (91.6%) = 0.9068 g fine. To clear 0.990 g fine completely, pick 24K (999) or enter 1.081 g @ 22K.",
                  },
                  {
                    menu: "Job Cards (/manufacturing/job-cards) & Kanban (/manufacturing/board)",
                    formula: "Pending (g) = Issued − Returned Ready − Scrap • Loss % = (Issued − Returned − Scrap) ÷ Issued × 100 • Alert when Loss % > Tolerance % • Default 6 stages auto-loaded.",
                    example: "Example: Issued 10.000 g, Returned 9.700 g, Scrap 0.200 g → Loss 0.100 g (1.00%).",
                  },
                  {
                    menu: "Raw Materials Vault (/manufacturing/raw-materials)",
                    formula: "GRAM items: Live Value = Stock Qty × Live Metal Rate/g • PIECE / CARAT items: Stock Value = Stock Qty × avgCostPerUnit (never multiplied by 22K rate).",
                    example: "Example: RM-FIND-CLSP (120 PIECE × ₹1,450) = ₹1,74,000.00 • RM-22K-GRAIN (480 g × ₹11,550) = ₹55,44,000.00.",
                  },
                  {
                    menu: "Gold Reconciliation & Profit Simulator (/manufacturing/intelligence)",
                    formula: "Total Exposure = Pending Fine Gold × Live 24K Rate/g • Simulator: Net Wt × Purity% = Fine • Expected Loss = Fine × Wastage% • Recovery = Loss × Recovery% • Total Cost = Metal + Loss − Recovery + Labour + Stone + Misc • Margin % = (Revenue − Cost) ÷ Revenue × 100.",
                    example: "Example: 48g @ 91.6% = 43.968 g fine; 2% loss = 0.8794 g; 50% recovery = 0.4397 g.",
                  },
                ],
              },
              {
                section: "ADMINISTRATION, ACCOUNTING & BI",
                color: "border-slate-200 bg-slate-50/70",
                items: [
                  {
                    menu: "OrnaBooks (/ornabooks)",
                    formula: "Double-Entry Accounting: Every approved voucher posts equal Debit (Dr) = Credit (Cr) • Trial Balance Diff = |Total Dr − Total Cr| • Balanced when Diff = ₹0.00.",
                    example: "Example: Output GST (POS) vs Input GST (Purchases) reconciled directly in the closing checklist.",
                  },
                  {
                    menu: "Accounts (/accounts)",
                    formula: "Net Contribution = Sales Revenue − Purchases − Shop Expenses • To Collect = Σ(Customer.balanceDue) • To Pay = Σ(Supplier.balancePayable).",
                    example: "Example: GST Collected split evenly as CGST (50%) + SGST (50%).",
                  },
                  {
                    menu: "Profit Leakage (/bi/profit-leakage) & BI Suite (/bi/suite)",
                    formula: "Compares expected selling price (at historical rate + making) vs actual invoice total, flagging unapproved discounts, negative margins & dead-stock ageing buckets (0–30, 31–60, 61–90, 91–180, 181–365, >365 days).",
                    example: "Example: Uses exact live DB invoices, job cards, repairs & inventory age.",
                  },
                ],
              },
            ].map((group) => (
              <div key={group.section} className="space-y-2.5">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{group.section}</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {group.items.map((item) => (
                    <div key={item.menu} className={`rounded-xl border p-3.5 space-y-1.5 text-xs ${group.color}`}>
                      <p className="font-bold text-slate-900">{item.menu}</p>
                      <p className="font-mono text-[10.5px] leading-relaxed text-slate-700 bg-white/80 border border-slate-200/70 rounded-lg px-2.5 py-1.5">
                        {item.formula}
                      </p>
                      <p className="text-[11px] text-slate-600">{item.example}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* Step-by-Step Security & Gold-Shortage Resolution Playbook */}
          <div className="rounded-2xl border border-amber-200/80 bg-amber-50/30 p-6 shadow-xs space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Security &amp; Gold-Shortage Resolution Playbook (કોઈ પણ ભૂલ / ઘટ ક્યાંથી કેવી રીતે Resolve કરવી)</h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Every security check in OrnaOS links directly to the exact tab where you verify and fix the issue — no guessing required.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              {[
                { step: "1. AI Issue Resolver", route: "/ai-center", desc: "24/7 AI scans all ledgers, overdue jobs, low stock, & variances. Click any issue row to jump directly to its source page." },
                { step: "2. Gold Intelligence Flags", route: "/gold-intelligence", desc: "Click the blinking 'Locate & Fix →' button on any red SHORTAGE card or finding row to jump straight to the exact Karigar, Job Card, Sale, or Vault page." },
                { step: "3. Karigar Diff / Negative Block", route: "/manufacturing/karigars", desc: "Click the blinking 'Check Diff' pill to open the guided popup → choose 'Sync Balance from Ledger' OR 'Go to Ledger & Highlight Fix Form'." },
                { step: "4. Job Card Variance / Late", route: "/manufacturing/job-cards", desc: "Scan the Job Card barcode to see Issued − Returned − Scrap = Pending. Log missing scrap/return weight to settle within tolerance." },
                { step: "5. Movement Control & Clean Close", route: "/movement-control", desc: "Before closing showroom, verify zero Open Obligations and zero Untracked SKUs. Use 'Locate / Rescan' for any missing tray handover." },
                { step: "6. OrnaBooks Trial Balance", route: "/ornabooks", desc: "Check Day Book for pending/unapproved vouchers. Approve or reverse entries until Trial Balance shows 'Balanced ✓ (Diff ₹0.00)'." },
              ].map((s) => (
                <div key={s.step} className="rounded-xl border border-amber-200/70 bg-white p-3.5 space-y-1.5">
                  <p className="font-bold text-slate-900">{s.step}</p>
                  <p className="font-mono text-[10.5px] text-[#4F46E5]">{s.route}</p>
                  <p className="text-[11px] text-slate-600 leading-relaxed">{s.desc}</p>
                </div>
              ))}
            </div>
          </div>
          </div>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 text-center text-[11px] text-slate-400">
        {cl.footer}
      </footer>
    </div>
  );
}
