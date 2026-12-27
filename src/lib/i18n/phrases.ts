import type { Lang } from "./dictionaries";

/**
 * Comprehensive UI phrase dictionary for instant, offline-first
 * full-software Gujarati (gu) and Hindi (hi) translation.
 * Keys are English UI strings (matched case-insensitively after trimming).
 */
export const UI_PHRASES: Record<string, { gu: string; hi: string }> = {
  // Navigation Sections & Sidebar Items
  "Core": { gu: "મુખ્ય", hi: "मुख्य" },
  "Showroom": { gu: "શોરૂમ", hi: "शोरूम" },
  "Manufacturing": { gu: "મેન્યુફેક્ચરિંગ", hi: "मैन्युफैक्चरिंग" },
  "Administration": { gu: "એડમિનિસ્ટ્રેશન", hi: "एडमिनिस्ट्रेशन" },
  "My Work": { gu: "મારું કામ", hi: "मेरा काम" },
  "My Allowed Tabs": { gu: "મારા માન્ય મેનુ", hi: "मेरे अनुमत टैब" },
  "Dashboard": { gu: "ડેશબોર્ડ", hi: "डैशबोर्ड" },
  "Gold & Silver Rates": { gu: "સોના-ચાંદીના ભાવ", hi: "सोना-चांदी के भाव" },
  "SmartWeigh Tagging": { gu: "સ્માર્ટ-વે ટેગિંગ", hi: "स्मार्ट-वे टैगिंग" },
  "Movement Control": { gu: "મૂવમેન્ટ કંટ્રોલ અને જર્નલ", hi: "मूवमेंट कंट्रोल और जर्नल" },
  "Movement Control & Custody Journal": { gu: "મૂવમેન્ટ કંટ્રોલ અને કસ્ટડી જર્નલ", hi: "मूवमेंट कंट्रोल और कस्टडी जर्नल" },
  "Smart Worker Mode": { gu: "સ્માર્ટ વર્કર મોડ", hi: "स्मार्ट वर्कर मोड" },
  "Roboflow Vision & QC": { gu: "AI વિઝન અને QC", hi: "AI विज़न और QC" },
  "AI Control Center": { gu: "AI કંટ્રોલ સેન્ટર", hi: "AI कंट्रोल सेंटर" },
  "Powerful Features": { gu: "પાવરફુલ ફીચર્સ", hi: "पावरफुल फीचर्स" },
  "Customers & Suppliers": { gu: "ગ્રાહકો અને વેપારીઓ", hi: "ग्राहक और सप्लायर" },
  "Stone Store": { gu: "સ્ટોન અને ડાયમંડ સ્ટોર", hi: "स्टोन और डायमंड स्टोर" },
  "Product Catalogue": { gu: "પ્રોડક્ટ કેટલોગ", hi: "प्रोडक्ट कैटलॉग" },
  "Purchases & OCR": { gu: "ખરીદી અને OCR", hi: "खरीद और OCR" },
  "POS Billing": { gu: "POS બિલિંગ", hi: "POS बिलिंग" },
  "Sales & Returns": { gu: "વેચાણ અને રિટર્ન", hi: "बिक्री और रिटर्न" },
  "Old Gold & Repairs": { gu: "જૂનું સોનું અને રિપેર", hi: "पुराना सोना और रिपेयर" },
  "Schemes, Memos & Vault": { gu: "સ્કીમ, મેમો અને વોલ્ટ", hi: "स्कीम, मेमो और वॉल्ट" },
  "Smart AI Assistant": { gu: "સ્માર્ટ AI આસિસ્ટન્ટ", hi: "स्मार्ट AI असिस्टेंट" },
  "Smart Operations": { gu: "સ્માર્ટ ઓપરેશન્સ", hi: "स्मार्ट ऑपरेशंस" },
  "WhatsApp Marketing": { gu: "વોટ્સએપ માર્કેટિંગ", hi: "व्हाट्सएप मार्केटिंग" },
  "Enterprise Hub": { gu: "એન્ટરપ્રાઇઝ હબ", hi: "एंटरप्राइज हब" },
  "Showroom Reports": { gu: "શોરૂમ રિપોર્ટ્સ", hi: "शोरूम रिपोर्ट्स" },
  "Workshop Overview": { gu: "વર્કશોપ ડેશબોર્ડ", hi: "वर्कशॉप डैशबोर्ड" },
  "Raw Materials & Scrap": { gu: "કાચો માલ અને સ્ક્રેપ", hi: "कच्चा माल और स्क्रैप" },
  "3D CAD & Designs": { gu: "3D CAD અને ડિઝાઇન", hi: "3D CAD और डिज़ाइन" },
  "Production Orders": { gu: "પ્રોડક્શન ઓર્ડર", hi: "प्रोडक्शन ऑर्डर" },
  "Karigars & Gold Ledger": { gu: "કારીગર અને સોનાનું ખાતું", hi: "कारीगर और गोल्ड लेजर" },
  "Job Cards & Scan": { gu: "જોબ કાર્ડ અને સ્કેન", hi: "जॉब कार्ड और स्कैन" },
  "Production Board": { gu: "પ્રोडક્શન બોર્ડ", hi: "प्रोडक्शन बोर्ड" },
  "Gold & Profit Hub": { gu: "સોનું અને નફા હબ", hi: "गोल्ड और प्रॉफिट हब" },
  "Smart Workshop Suite": { gu: "સ્માર્ટ વર્કશોપ સ્યૂટ", hi: "स्मार्ट वर्कशॉप सुइट" },
  "Manufacturing Reports": { gu: "મેન્યુફેક્ચરિંગ રિપોર્ટ્સ", hi: "मैन्युफैक्चरिंग रिपोर्ट्स" },
  "Platform Superadmin": { gu: "પ્લેટફોર્મ સુપરએડમિન", hi: "प्लेटफॉर्म सुपरएडमिन" },
  "OrnaBooks (Tally)": { gu: "ઓર્નાબુક્સ (ટેલી)", hi: "ओर्नाबुक्स (टैली)" },
  "Profit Leakage Detector": { gu: "પ્રોફિટ લીકેજ ડિટેક્ટર", hi: "प्रॉफिट लीकेज डिटेक्टर" },
  "BI Intelligence Suite": { gu: "BI ઇન્ટેલિજન્સ સ્યૂટ", hi: "BI इंटेलिजेंस सुइट" },
  "Accounts & Audit": { gu: "હિસાબ અને ઓડિટ", hi: "खाते और ऑडिट" },
  "Tally Books": { gu: "ટેલી બુક્સ", hi: "टैली बुक्स" },
  "Hardware & Scales": { gu: "હાર્ડવેર અને વજન કાંટા", hi: "हार्डवेयर और वजन कांटा" },
  "Settings & Backups": { gu: "સેટિંગ્સ અને બેકઅપ", hi: "सेटिंग्स और बैकअप" },

  // Top Header & Global Controls
  "Search products, job cards, customers, invoices...": { gu: "પ્રોડક્ટ, જોબ કાર્ડ, ગ્રાહક, બિલ શોધો...", hi: "प्रोडक्ट, जॉब कार्ड, ग्राहक, बिल खोजें..." },
  "Install App": { gu: "એપ ઇન્સ્ટોલ કરો", hi: "ऐप इंस्टॉल करें" },
  "Online": { gu: "ઓનલાઇન", hi: "ऑनलाइन" },
  "Offline": { gu: "ઓફલાઇન", hi: "ऑफलाइन" },
  "Quick Create": { gu: "ઝડપી એન્ટ્રી", hi: "त्वरित एंट्री" },
  "Voice Entry": { gu: "વોઇસ એન્ટ્રી", hi: "वॉइस एंट्री" },
  "Ask OrnaAI": { gu: "OrnaAI ને પૂછો", hi: "OrnaAI से पूछें" },
  "Sign Out": { gu: "લોગ આઉટ", hi: "लॉग आउट" },
  "Toggle sidebar": { gu: "સાઇડબાર ખોલો/બંધ કરો", hi: "साइडबार खोलें/बंद करें" },
  "OrnaOS Quick Command Palette": { gu: "ઓર્નાઓએસ ઝડપી મેનુ શોધ", hi: "ओर्नाओएस त्वरित मेनू खोज" },
  "ESC to close": { gu: "બંધ કરવા ESC દબાવો", hi: "बंद करने के लिए ESC दबाएं" },
  "No results found": { gu: "કોઈ પરિણામ મળ્યું નથી", hi: "कोई परिणाम नहीं मिला" },

  // Dashboard & KPIs
  "Today's Sales": { gu: "આજનું વેચાણ", hi: "आज की बिक्री" },
  "In-Stock Items": { gu: "સ્ટોકમાં દાગીના", hi: "स्टॉक में आइटम" },
  "Active Job Cards": { gu: "ચાલુ જોબ કાર્ડ", hi: "सक्रिय जॉब कार्ड" },
  "Gold with Karigars": { gu: "કારીગર પાસે સોનું", hi: "कारीगर के पास सोना" },
  "Pending Confirmations": { gu: "મંજૂરી બાકી", hi: "पुष्टि लंबित" },
  "Open Alerts": { gu: "ચાલુ એલર્ટ્સ", hi: "सक्रिय अलर्ट" },
  "Live Bullion Rates": { gu: "લાઇવ સોના-ચાંદીના ભાવ", hi: "लाइव बुलियन भाव" },
  "Live Feed Connected": { gu: "લાઇવ ફીડ જોડાયેલ", hi: "लाइव फीड कनेक्टेड" },
  "24/7 AI Gold Monitor": { gu: "24/7 AI ગોલ્ડ મોનિટર", hi: "24/7 AI गोल्ड मॉनिटर" },
  "Open AI Issue Resolver": { gu: "AI ઇસ્યુ રિઝોલ્વર ખોલો", hi: "AI इश्यू रिज़ॉल्वर खोलें" },
  "Sales Revenue & Cumulative Trend (INR)": { gu: "વેચાણ આવક અને કુલ ટ્રેન્ડ (₹)", hi: "बिक्री राजस्व और संचयी ट्रेंड (₹)" },
  "7 Days": { gu: "7 દિવસ", hi: "7 दिन" },
  "Monthly": { gu: "માસિક", hi: "मासिक" },
  "3 Months": { gu: "3 મહિના", hi: "3 महीने" },
  "6 Months": { gu: "6 મહિના", hi: "6 महीने" },
  "Yearly": { gu: "વાર્ષિક", hi: "वार्षिक" },
  "Explore All": { gu: "બધું જુઓ", hi: "सभी देखें" },
  "Issues": { gu: "સમસ્યાઓ", hi: "समस्याएं" },
  "Auto-Fix": { gu: "ઓટો-ફિક્સ", hi: "ऑटो-फिक्स" },
  "Critical": { gu: "ગંભીર", hi: "गंभीर" },
  "Refresh Live": { gu: "લાઇવ ભાવ રિફ્રેશ કરો", hi: "लाइव भाव रिफ्रेश करें" },
  "Apply Ahmedabad Live Rates to Store": { gu: "અમદાવાદ લાઇવ ભાવ સ્ટોરમાં લાગુ કરો", hi: "अहमदाबाद लाइव भाव स्टोर में लागू करें" },
  "Rate History": { gu: "ભાવનો ઇતિહાસ", hi: "भाव इतिहास" },
  "Update Today's Rate": { gu: "આજનો ભાવ અપડેટ કરો", hi: "आज का भाव अपडेट करें" },
  "Save New Rate": { gu: "નવો ભાવ સાચવો", hi: "नया भाव सहेजें" },
  "Weight & Purity Price Simulator": { gu: "વજન અને પ્યોરિટી ભાવ સિમ્યુલેટર", hi: "वजन और शुद्धता मूल्य सिम्युलेटर" },
  "Estimated Total": { gu: "અંદાજિત કુલ", hi: "अनुमानित कुल" },

  // Common Buttons & Actions
  "Save": { gu: "સાચવો", hi: "सहेजें" },
  "Save Changes": { gu: "ફેરફારો સાચવો", hi: "परिवर्तन सहेजें" },
  "Save Customer": { gu: "ગ્રાહક સાચવો", hi: "ग्राहक सहेजें" },
  "Cancel": { gu: "રદ કરો", hi: "रद्द करें" },
  "Confirm": { gu: "મંજૂર કરો", hi: "पुष्टि करें" },
  "Delete": { gu: "કાઢી નાખો", hi: "हटाएं" },
  "Edit": { gu: "ફેરફાર કરો", hi: "संपादित करें" },
  "View": { gu: "જુઓ", hi: "देखें" },
  "Close": { gu: "બંધ કરો", hi: "बंद करें" },
  "Add": { gu: "ઉમેરો", hi: "जोड़ें" },
  "Create": { gu: "બનાવો", hi: "बनाएं" },
  "Search": { gu: "શોધો", hi: "खोजें" },
  "Refresh": { gu: "રિફ્રેશ", hi: "रिफ्रेश" },
  "Re-scan": { gu: "ફરી સ્કેન કરો", hi: "फिर से स्कैन करें" },
  "Retry": { gu: "ફરી પ્રયત્ન કરો", hi: "पुनः प्रयास करें" },
  "Download": { gu: "ડાઉનલોડ", hi: "डाउनलोड" },
  "Export": { gu: "એક્સપોર્ટ", hi: "एक्सपोर्ट" },
  "Export Excel": { gu: "એક્સેલ ડાઉનલોડ", hi: "एक्सेल एक्सपोर्ट" },
  "Print": { gu: "પ્રિન્ટ", hi: "प्रिंट" },
  "Copy": { gu: "કોપી કરો", hi: "कॉपी करें" },
  "Submit": { gu: "સબમિટ કરો", hi: "सबमिट करें" },
  "Apply": { gu: "લાગુ કરો", hi: "लागू करें" },
  "Reset": { gu: "રીસેટ કરો", hi: "रीसेट करें" },
  "Filter": { gu: "ફિલ્ટર", hi: "फ़िल्टर" },
  "All": { gu: "બધા", hi: "सभी" },
  "Loading...": { gu: "લોડ થઈ રહ્યું છે...", hi: "लोड हो रहा है..." },
  "Scanning...": { gu: "સ્કેન થઈ રહ્યું છે...", hi: "स्कैन हो रहा है..." },
  "No data found": { gu: "કોઈ માહિતી મળી નથી", hi: "कोई डेटा नहीं मिला" },
  "No Stock Available": { gu: "સ્ટોક ઉપલબ્ધ નથી", hi: "स्टॉक उपलब्ध नहीं है" },
  "Run Scan": { gu: "સ્કેન ચલાવો", hi: "स्कैन चलाएं" },
  "Run Reconciliation": { gu: "મેળવણી ચલાવો", hi: "मिलान चलाएं" },
  "Run Simulation": { gu: "સિમ્યુલેશન ચલાવો", hi: "सिमुलेशन चलाएं" },
  "Mark Reviewed": { gu: "તપાસ્યું તરીકે માર્ક કરો", hi: "समीक्षित चिह्नित करें" },
  "Approve": { gu: "મંજૂર કરો", hi: "स्वीकृत करें" },
  "Reject": { gu: "નામંજૂર કરો", hi: "अस्वीकार करें" },
  "Flag": { gu: "ફ્લેગ કરો", hi: "फ्लैग करें" },
  "Approved": { gu: "મંજૂર", hi: "स्वीकृत" },
  "Pending": { gu: "બાકી", hi: "लंबित" },
  "Completed": { gu: "પૂર્ણ", hi: "पूर्ण" },
  "In Progress": { gu: "ચાલુ છે", hi: "प्रगति में" },
  "Active": { gu: "સક્રિય", hi: "सक्रिय" },
  "Inactive": { gu: "નિષ્ક્રિય", hi: "निष्क्रिय" },
  "Verified": { gu: "ચકાસાયેલ", hi: "सत्यापित" },
  "Open": { gu: "ખુલ્લું", hi: "खुला" },
  "Resolved": { gu: "ઉકેલાયેલ", hi: "हल किया गया" },
  "Back": { gu: "પાછળ", hi: "वापस" },
  "Next": { gu: "આગળ", hi: "अगला" },
  "Previous": { gu: "પાછલું", hi: "पिछला" },
  "Yes": { gu: "હા", hi: "हाँ" },
  "No": { gu: "ના", hi: "नहीं" },
  "Optional": { gu: "વૈકલ્પિક", hi: "वैकल्पिक" },
  "Required": { gu: "ફરજિયાત", hi: "आवश्यक" },
  "Use live": { gu: "લાઇવ ભાવ વાપરો", hi: "लाइव भाव उपयोग करें" },
  "Share on WhatsApp": { gu: "વોટ્સએપ પર શેર કરો", hi: "व्हाट्सएप पर शेयर करें" },
  "Send on WhatsApp": { gu: "વોટ્સએપ પર મોકલો", hi: "व्हाट्सएप पर भेजें" },

  // Forms, Labels & Table Headers
  "Name": { gu: "નામ", hi: "नाम" },
  "Full Name": { gu: "પૂરું નામ", hi: "पूरा नाम" },
  "Phone": { gu: "મોબાઇલ નંબર", hi: "मोबाइल नंबर" },
  "Mobile": { gu: "મોબાઇલ", hi: "मोबाइल" },
  "Email": { gu: "ઈમેઈલ", hi: "ईमेल" },
  "Password": { gu: "પાસવર્ડ", hi: "पासवर्ड" },
  "City": { gu: "શહેર", hi: "शहर" },
  "Address": { gu: "સરનામું", hi: "पता" },
  "Date": { gu: "તારીખ", hi: "तिथि" },
  "Effective At": { gu: "લાગુ સમય", hi: "प्रभावी समय" },
  "Notes": { gu: "નોંધ", hi: "नोट्स" },
  "Description": { gu: "વિગત", hi: "विवरण" },
  "Category": { gu: "કેટેગરી", hi: "श्रेणी" },
  "Status": { gu: "સ્થિતિ", hi: "स्थिति" },
  "Action": { gu: "ક્રિયા", hi: "कार्रवाई" },
  "Actions": { gu: "ક્રિયાઓ", hi: "कार्रवाइयाँ" },
  "Amount": { gu: "રકમ", hi: "राशि" },
  "Total": { gu: "કુલ", hi: "कुल" },
  "Grand Total": { gu: "કુલ રકમ", hi: "कुल राशि" },
  "Subtotal": { gu: "પેટા કુલ", hi: "उप-कुल" },
  "Discount": { gu: "ડિસ્કાઉન્ટ", hi: "छूट" },
  "Taxable value": { gu: "ટેક્સપાત્ર રકમ", hi: "कर योग्य राशि" },
  "GST %": { gu: "GST %", hi: "GST %" },
  "GST amount": { gu: "GST રકમ", hi: "GST राशि" },
  "Total payable": { gu: "ચૂકવવાપાત્ર કુલ", hi: "देय कुल राशि" },
  "Metal / Purity": { gu: "મેટલ / પ્યોરિટી", hi: "धातु / शुद्धता" },
  "Metal": { gu: "મેટલ", hi: "धातु" },
  "Purity": { gu: "પ્યોરિટી", hi: "शुद्धता" },
  "Metal value": { gu: "સોનાની કિંમત", hi: "धातु मूल्य" },
  "Making charge": { gu: "મેકિંગ ચાર્જ", hi: "मेकिंग चार्ज" },
  "Making value": { gu: "મેકિંગ રકમ", hi: "मेकिंग मूल्य" },
  "Stone charge": { gu: "સ્ટોન ચાર્જ", hi: "स्टोन चार्ज" },
  "Stone charges": { gu: "સ્ટોન ચાર્જ", hi: "स्टोन चार्ज" },
  "Rate per gram": { gu: "પ્રતિ ગ્રામ ભાવ", hi: "प्रति ग्राम भाव" },
  "Gross Weight": { gu: "કુલ વજન (Gross)", hi: "कुल वजन (Gross)" },
  "Net Weight": { gu: "નેટ વજન (Net)", hi: "नेट वजन (Net)" },
  "Stone Weight": { gu: "સ્ટોન વજન", hi: "स्टोन वजन" },
  "Fine Weight": { gu: "ફાઇન વજન", hi: "फाइन वजन" },
  "Wastage %": { gu: "ઘટ / વેસ્ટેજ %", hi: "वेस्टेज %" },
  "Quantity": { gu: "જથ્થો", hi: "मात्रा" },
  "Stock": { gu: "સ્ટોક", hi: "स्टॉक" },
  "Price": { gu: "કિંમત", hi: "कीमत" },
  "Code": { gu: "કોડ", hi: "कोड" },
  "SKU": { gu: "SKU", hi: "SKU" },
  "Barcode": { gu: "બારકોડ", hi: "बारकोड" },
  "Reference": { gu: "રેફરન્સ", hi: "संदर्भ" },
  "Department": { gu: "વિભાગ", hi: "विभाग" },
  "Role": { gu: "રોલ (ભૂમિકા)", hi: "भूमिका" },
  "Customer": { gu: "ગ્રાહક", hi: "ग्राहक" },
  "Supplier": { gu: "વેપારી / સપ્લાયર", hi: "सप्लायर" },
  "Karigar": { gu: "કારીગર", hi: "कारीगर" },
  "Recorded By": { gu: "નોંધનાર", hi: "दर्जकर्ता" },
  "Branch / location": { gu: "શાખા / સ્થળ", hi: "शाखा / स्थान" },
  "Tray / Counter": { gu: "ટ્રે / કાઉન્ટર", hi: "ट्रे / काउंटर" },
  "Due Date": { gu: "ડિલિવરી તારીખ", hi: "देय तिथि" },
  "Priority": { gu: "પ્રાથમિકતા", hi: "प्राथमिकता" },
  "Weight": { gu: "વજન", hi: "वजन" },
  "Value": { gu: "કિંમત", hi: "मूल्य" },
  "Age": { gu: "ઉંમર (દિવસ)", hi: "उम्र (दिन)" },
  "Product": { gu: "પ્રોડક્ટ / દાગીનો", hi: "प्रोडक्ट / आभूषण" },
  "Item": { gu: "દાગીનો", hi: "आइटम" },
  "Items": { gu: "દાગીનાઓ", hi: "आइटम" },
  "Add Customer": { gu: "નવો ગ્રાહક ઉમેરો", hi: "नया ग्राहक जोड़ें" },
  "Customer Directory": { gu: "ગ્રાહક યાદી", hi: "ग्राहक निर्देशिका" },
  "Supplier Directory": { gu: "વેપારી યાદી", hi: "सप्लायर निर्देशिका" },
  "Customer Price Rules": { gu: "ગ્રાહક ભાવ નિયમો", hi: "ग्राहक मूल्य नियम" },
  "Price List": { gu: "ભાવ યાદી", hi: "मूल्य सूची" },
  "Making Discount %": { gu: "મેકિંગ ડિસ્કાઉન્ટ %", hi: "मेकिंग छूट %" },
  "Standard": { gu: "સામાન્ય ભાવ", hi: "मानक" },
  "This customer": { gu: "આ ગ્રાહક", hi: "यह ग्राहक" },
  "Line": { gu: "વિગત", hi: "विवरण" },
  "Per gram": { gu: "પ્રતિ ગ્રામ", hi: "प्रति ग्राम" },
  "Purchase": { gu: "ખરીદી", hi: "खरीद" },
  "Opening stock": { gu: "શરૂઆતનો સ્ટોક", hi: "प्रारंभिक स्टॉक" },

  // Showroom BI & Smart Pages
  "Orna Profit Leakage Detector": { gu: "ઓર્ના પ્રોફિટ લીકેજ ડિટેક્ટર", hi: "ओर्ना प्रॉफिट लीकेज डिटेक्टर" },
  "Potential Leakage": { gu: "સંભવિત નફાનું નુકસાન", hi: "संभावित मार्जिन रिसाव" },
  "Confirmed Leakage": { gu: "ખાતરી કરેલ નુકસાન", hi: "पुष्ट रिसाव" },
  "Approved Exceptions": { gu: "મંજૂર અપવાદો", hi: "स्वीकृत अपवाद" },
  "Sales Analysed": { gu: "તપાસેલ વેચાણ", hi: "विश्लेषित बिक्री" },
  "Detected Exceptions": { gu: "મળેલ અપવાદો", hi: "मिले अपवाद" },
  "Expected": { gu: "અપેક્ષિત", hi: "अपेक्षित" },
  "Actual": { gu: "વાસ્તવિક", hi: "वास्तविक" },
  "Difference": { gu: "તફાવત", hi: "अंतर" },
  "Dead Stock Intelligence": { gu: "ડેડ સ્ટોક ઇન્ટેલિજન્સ", hi: "डेड स्टॉक इंटेलिजेंस" },
  "Dead Stock": { gu: "ન વેચાતો સ્ટોક (ડેડ સ્ટોક)", hi: "डेड स्टॉक" },
  "Gold Settlement Scanner": { gu: "ગોલ્ડ સેટલમેન્ટ સ્કેનર", hi: "गोल्ड सेटलमेंट स्कैनर" },
  "Business Simulator": { gu: "બિઝનેસ સિમ્યુલેટર", hi: "बिजनेस सिम्युलेटर" },
  "Tied-Up Capital": { gu: "અટવાયેલી મૂડી", hi: "अटकी हुई पूंजी" },
  "Tied-Up Weight": { gu: "અટવાયેલું વજન", hi: "अटका हुआ वजन" },
  "Recommendation": { gu: "ભલામણ / સૂચન", hi: "सुझाव" },
  "Ageing Buckets": { gu: "સ્ટોક ઉંમર વિભાગો", hi: "स्टॉक आयु बकेट" },
  "Base": { gu: "બેઝ (હાલનું)", hi: "बेस (वर्तमान)" },
  "Conservative": { gu: "ઓછો અંદાજ", hi: "रूढ़िवादी" },
  "Optimistic": { gu: "શ્રેષ્ઠ અંદાજ", hi: "आशावादी" },
  "Projected Revenue": { gu: "અંદાજિત આવક", hi: "अनुमानित राजस्व" },
  "Estimated Profit": { gu: "અંદાજિત નફો", hi: "अनुमानित लाभ" },
  "Margin %": { gu: "માર્જિન %", hi: "मार्जिन %" },
  "Matched": { gu: "મેળ ખાધું", hi: "मिलान हुआ" },
  "Tolerance Diff": { gu: "નાનો તફાવત", hi: "सहिष्णुता अंतर" },
  "Missing in OrnaOS": { gu: "OrnaOS માં ખૂટે છે", hi: "OrnaOS में गायब" },
  "Missing in Statement": { gu: "સ્ટેટમેન્ટમાં ખૂટે છે", hi: "स्टेटमेंट में गायब" },

  // Smart Assistant, Smart Ops & Manufacturing Smart Suite
  "Budget Finder": { gu: "બજેટ ફાઇન્ડર", hi: "बजट फाइंडर" },
  "Wedding Builder": { gu: "વેડિંગ પેકેજ બિલ્ડર", hi: "वेडिंग पैकेज बिल्डर" },
  "Universal Scanner": { gu: "યુનિવર્સલ સ્કેનર", hi: "यूनिवर्सल स्कैनर" },
  "Owner Briefing": { gu: "માલિકનું દૈનિક બ્રીફિંગ", hi: "ओनर डेली ब्रीफिंग" },
  "Jewellery DNA": { gu: "જ્વેલરી DNA (ટેગ વગર શોધો)", hi: "ज्वेलरी DNA" },
  "Display Planner": { gu: "ડિસ્પ્લે પ્લાનર", hi: "डिस्प्ले प्लानर" },
  "Business Continuity": { gu: "બિઝનેસ કન્ટિન્યુઇટી (માલિક બહાર મોડ)", hi: "बिजनेस कंटिन्यूटी" },
  "Melting Planner": { gu: "સ્માર્ટ મેલ્ટિંગ પ્લાનર", hi: "स्मार्ट मेल्टिंग प्लानर" },
  "Customer Gold Protection": { gu: "ગ્રાહકના સોનાનું રક્ષણ", hi: "ग्राहक स्वर्ण सुरक्षा" },
  "Defect DNA": { gu: "મેન્યુફેક્ચરિંગ ડિફેક્ટ DNA", hi: "डिफेक्ट DNA" },
  "Total Available Fine Gold": { gu: "કુલ ઉપલબ્ધ ફાઇન ગોલ્ડ", hi: "कुल उपलब्ध फाइन गोल्ड" },
  "Total Required Fine Gold": { gu: "કુલ જરૂરી ફાઇન ગોલ્ડ", hi: "कुल आवश्यक फाइन गोल्ड" },
  "Shortage": { gu: "ખોટ / ખૂટતું સોનું", hi: "कमी" },
  "Generate Plan": { gu: "પ્લાન બનાવો", hi: "योजना बनाएं" },
  "Trace Defect": { gu: "ડિફેક્ટ ટ્રેસ કરો", hi: "डिफेक्ट ट्रेस करें" },
  "Find Matching Jewellery": { gu: "મેળ ખાતો દાગીનો શોધો", hi: "मिलता-जुलता आभूषण खोजें" },
  "Activate Owner Away Mode": { gu: "માલિક બહાર મોડ ચાલુ કરો", hi: "ओनर अवे मोड चालू करें" },

  // Stone Store & Workshop
  "Receive and Tag a Stone": { gu: "સ્ટોન મેળવો અને ટેગ કરો", hi: "स्टोन प्राप्त करें और टैग करें" },
  "Record a stock movement": { gu: "સ્ટોક હલનચલન નોંધો", hi: "स्टॉक मूवमेंट दर्ज करें" },
  "Internal stone / tag no.": { gu: "આંતરિક સ્ટોન / ટેગ નં.", hi: "आंतरिक स्टोन / टैग नं." },
  "Intake source": { gu: "આવકનો સ્ત્રોત", hi: "आवक स्रोत" },
  "Stone type": { gu: "સ્ટોનનો પ્રકાર", hi: "स्टोन का प्रकार" },
  "Diamond": { gu: "હીરો (ડાયમંડ)", hi: "हीरा (डायमंड)" },
  "Certificate no.": { gu: "સર્ટિફિકેટ નં.", hi: "सर्टिफिकेट नं." },
  "Shape": { gu: "આકાર", hi: "आकार" },
  "Lot no.": { gu: "લોટ નં.", hi: "लॉट नं." },
  "Colour": { gu: "રંગ", hi: "रंग" },
  "Clarity": { gu: "ક્લેરિટી", hi: "क्लैरिटी" },
  "Cut": { gu: "કટ", hi: "कट" },
  "Cost": { gu: "ખર્ચ", hi: "लागत" },
  "No results": { gu: "કોઈ પરિણામ નથી", hi: "कोई परिणाम नहीं" },
  "All Modules": { gu: "બધા મોડ્યુલ્સ", hi: "सभी मॉड्यूल" },
  "Total Products": { gu: "કુલ પ્રોડક્ટ્સ", hi: "कुल प्रोडक्ट्स" },
  "Total Customers": { gu: "કુલ ગ્રાહકો", hi: "कुल ग्राहक" },
  "Total Orders": { gu: "કુલ ઓર્ડર", hi: "कुल ऑर्डर" },
  "Pending Approvals": { gu: "મંજૂરી બાકી", hi: "लंबित अनुमोदन" },
  "Overdue Orders": { gu: "મોડા પડેલા ઓર્ડર", hi: "अतिदेय ऑर्डर" },
  "Open Alerts / Discrepancies": { gu: "ચાલુ એલર્ટ / તફાવત", hi: "सक्रिय अलर्ट / अंतर" },
};

// Build normalized lowercase lookup map once for O(1) exact matching
const NORMALIZED_MAP = new Map<string, { gu: string; hi: string }>();
for (const [en, trans] of Object.entries(UI_PHRASES)) {
  NORMALIZED_MAP.set(en.toLowerCase().trim(), trans);
}

// Ordered longest-first pairs for safe substring replacement of compound UI labels
const SORTED_ENTRIES = Object.entries(UI_PHRASES)
  .filter(([en]) => en.length >= 8)
  .sort((a, b) => b[0].length - a[0].length);

const SKIP_PATTERN = /^[\d\s.,₹$%+\-/:()•|→←×#]+$|@|https?:\/\//i;

export function translateText(original: string, lang: Lang): string {
  if (lang === "en") return original;
  const leading = original.match(/^\s*/)?.[0] ?? "";
  const trailing = original.match(/\s*$/)?.[0] ?? "";
  const trimmed = original.trim();
  if (!trimmed || trimmed.length < 2) return original;
  if (SKIP_PATTERN.test(trimmed)) return original;

  // Strip optional trailing punctuation like ":", "*", "→", "..."
  const punctMatch = trimmed.match(/^(.*?)([:*→…]+)$/);
  const core = punctMatch ? punctMatch[1].trim() : trimmed;
  const punct = punctMatch ? punctMatch[2] : "";

  const exact = NORMALIZED_MAP.get(core.toLowerCase());
  if (exact) {
    return `${leading}${exact[lang]}${punct}${trailing}`;
  }

  // Safe phrase replacement for longer UI sentences (word-boundary guarded)
  if (trimmed.length >= 10 && /[A-Za-z]{3,}/.test(trimmed)) {
    let out = core;
    let changed = false;
    for (const [en, trans] of SORTED_ENTRIES) {
      if (out.toLowerCase().includes(en.toLowerCase())) {
        const escaped = en.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const re = new RegExp(`(?<![A-Za-z0-9])${escaped}(?![A-Za-z0-9])`, "gi");
        if (re.test(out)) {
          out = out.replace(re, trans[lang]);
          changed = true;
        }
      }
    }
    if (changed) {
      return `${leading}${out}${punct}${trailing}`;
    }
  }

  return original;
}
