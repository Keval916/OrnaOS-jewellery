/**
 * Offline Gujarati & Devanagari (Hindi) → Clean English (Latin) Transliteration
 * Used so voice commands spoken in Gujarati or Hindi are always stored in clean,
 * searchable English (e.g. "મહેશભાઈ પટેલ" → "Maheshbhai Patel") with zero cloud cost.
 */

const COMMON_NAMES_MAP: Array<[RegExp, string]> = [
  [/મહેશભાઈ|મહેશ\s*ભાઈ|महेशभाई|महेश\s*भाई/g, "Maheshbhai"],
  [/મેહુલભાઈ|મેહુલ\s*ભાઈ|मेहुलभाई|मेहुल\s*भाई/g, "Mehulbhai"],
  [/રમેશભાઈ|રમેશ\s*ભાઈ|रमेशभाई|रमेश\s*भाई/g, "Rameshbhai"],
  [/સુરેશભાઈ|સુરેશ\s*ભાઈ|सुरेशभाई|सुरेश\s*भाई/g, "Sureshbhai"],
  [/કેતનભાઈ|કેતન\s*ભાઈ|केतनभाई|केतन\s*भाई/g, "Ketanbhai"],
  [/કેવલભાઈ|કેવલ\s*ભાઈ|केवलभाई|केवल\s*भाई/g, "Kevalbhai"],
  [/દિનેશભાઈ|દિનેશ\s*ભાઈ|दिनेशभाई|दिनेश\s*भाई/g, "Dineshbhai"],
  [/હરેશભાઈ|હરેશ\s*ભાઈ|हरेशभाई|हरेश\s*भाई/g, "Hareshbhai"],
  [/જયેશભાઈ|જયેશ\s*ભાઈ|जयेशभाई|जयेश\s*भाई/g, "Jayeshbhai"],
  [/પ્રકાશભાઈ|પ્રકાશ\s*ભાઈ|प्रकाशभाई|प्रकाश\s*भाई/g, "Prakashbhai"],
  [/વિજયભાઈ|વિજય\s*ભાઈ|विजयभाई|विजय\s*भाई/g, "Vijaybhai"],
  [/કિરણભાઈ|કિરણ\s*ભાઈ|किरणभाई|किरण\s*भाई/g, "Kiranbhai"],
  [/સંજયભાઈ|સંજય\s*ભાઈ|संजयभाई|संजय\s*भाई/g, "Sanjaybhai"],
  [/અનિલભાઈ|અનિલ\s*ભાઈ|अनिलभाई|अनिल\s*भाई/g, "Anilbhai"],
  [/રાજુભાઈ|રાજુ\s*ભાઈ|राजूभाई|राजू\s*भाई/g, "Rajubhai"],
  [/પરેશભાઈ|પરેશ\s*ભાઈ|परेशभाई|परेश\s*भाई/g, "Pareshbhai"],
  [/નિલેશભાઈ|નિલેશ\s*ભાઈ|निलेशभाई|निलेश\s*भाई/g, "Nileshbhai"],
  [/સલમાન|सलमान/g, "Salman"],
  [/પટેલ|पटेल/g, "Patel"],
  [/સોની|सोनी/g, "Soni"],
  [/શાહ|शाह/g, "Shah"],
  [/પંચાલ|पंचाल/g, "Panchal"],
  [/મિસ્ત્રી|मिस्त्री/g, "Mistry"],
  [/ગજ્જર|गज्जर/g, "Gajjar"],
  [/કંસારા|कंसारा/g, "Kansara"],
  [/રાઠોડ|राठौड़|राठोड/g, "Rathod"],
  [/ચૌહાણ|चौहान/g, "Chauhan"],
  [/સોલંકી|सोलंकी/g, "Solanki"],
  [/પરમાર|परमार/g, "Parmar"],
  [/ગોહિલ|गोहिल/g, "Gohil"],
  [/મહેતા|मेहता/g, "Mehta"],
  [/જોશી|जोशी/g, "Joshi"],
  [/વ્યાસ|व्यास/g, "Vyas"],
  [/ત્રિવેદી|त्रिवेदी/g, "Trivedi"],
  [/પંડ્યા|पंड्या/g, "Pandya"],
  [/દવે|दवे/g, "Dave"],
  [/ભટ્ટ|भट्ट/g, "Bhatt"],
  [/ઠાકોર|ठाकोर/g, "Thakor"],
  [/વાઘેલા|वाघेला/g, "Vaghela"],
  [/કુમાર|कुमार/g, "Kumar"],
  [/ભાઈ|भाई/g, "bhai"],
  [/બેન|बहन|बेन/g, "ben"],
];

// Gujarati Unicode block (U+0A80–U+0AFF)
const GUJ_CONSONANTS: Record<string, string> = {
  "ક": "k", "ખ": "kh", "ગ": "g", "ઘ": "gh", "ઙ": "ng",
  "ચ": "ch", "છ": "chh", "જ": "j", "ઝ": "jh", "ઞ": "ny",
  "ટ": "t", "ઠ": "th", "ડ": "d", "ઢ": "dh", "ણ": "n",
  "ત": "t", "થ": "th", "દ": "d", "ધ": "dh", "ન": "n",
  "પ": "p", "ફ": "f", "બ": "b", "ભ": "bh", "મ": "m",
  "ય": "y", "ર": "r", "લ": "l", "ળ": "l", "વ": "v",
  "શ": "sh", "ષ": "sh", "સ": "s", "હ": "h",
};
const GUJ_VOWELS: Record<string, string> = {
  "અ": "a", "આ": "aa", "ઇ": "i", "ઈ": "i", "ઉ": "u", "ઊ": "u",
  "ઋ": "ri", "એ": "e", "ઐ": "ai", "ઓ": "o", "ઔ": "au",
};
const GUJ_MATRAS: Record<string, string> = {
  "ા": "a", "િ": "i", "ી": "i", "ુ": "u", "ૂ": "u",
  "ૃ": "ri", "ે": "e", "ૈ": "ai", "ો": "o", "ૌ": "au",
  "ં": "n", "ઃ": "h", "્": "", "ઁ": "n",
};

// Devanagari Unicode block (U+0900–U+097F)
const DEV_CONSONANTS: Record<string, string> = {
  "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "ng",
  "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "ny",
  "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n",
  "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
  "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m",
  "य": "y", "र": "r", "ल": "l", "ळ": "l", "व": "v",
  "श": "sh", "ष": "sh", "स": "s", "ह": "h",
};
const DEV_VOWELS: Record<string, string> = {
  "अ": "a", "आ": "aa", "इ": "i", "ई": "i", "उ": "u", "ऊ": "u",
  "ऋ": "ri", "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au",
};
const DEV_MATRAS: Record<string, string> = {
  "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u",
  "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au",
  "ं": "n", "ः": "h", "्": "", "ँ": "n",
};

function transliterateWord(word: string): string {
  // Pure ASCII word — keep as is
  if (!/[\u0A80-\u0AFF\u0900-\u097F]/.test(word)) return word;

  const isGuj = /[\u0A80-\u0AFF]/.test(word);
  const consonants = isGuj ? GUJ_CONSONANTS : DEV_CONSONANTS;
  const vowels = isGuj ? GUJ_VOWELS : DEV_VOWELS;
  const matras = isGuj ? GUJ_MATRAS : DEV_MATRAS;
  const virama = isGuj ? "્" : "्";

  const chars = Array.from(word);
  let out = "";
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];

    if (consonants[ch]) {
      out += consonants[ch];
      if (next && matras[next] !== undefined) {
        if (next === virama) {
          i++; // skip virama (suppress inherent vowel)
        } else if (next === "ં" || next === "ं" || next === "ઁ" || next === "ँ") {
          // Inherent 'a' + nasal
          out += "a";
        } else {
          out += matras[next];
          i++;
        }
      } else if (i < chars.length - 1) {
        // Inherent 'a' inside a word
        out += "a";
      }
      continue;
    }

    if (vowels[ch]) {
      out += vowels[ch];
      continue;
    }

    if (matras[ch] !== undefined) {
      out += matras[ch];
      continue;
    }

    if (/[a-zA-Z0-9]/.test(ch)) {
      out += ch;
    }
  }
  return out;
}

function toTitleCase(text: string): string {
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

/**
 * Converts Gujarati or Hindi text into clean Title-Cased English (Latin).
 * Example: "મહેશભાઈ પટેલ" → "Maheshbhai Patel"
 */
export function transliterateIndicToEnglish(input: string): string {
  let text = String(input || "").trim();
  if (!text) return "";

  // Convert Indic digits to ASCII digits
  text = text
    .replace(/[\u0AE6-\u0AEF]/g, (ch) => String(ch.charCodeAt(0) - 0x0ae6))
    .replace(/[\u0966-\u096F]/g, (ch) => String(ch.charCodeAt(0) - 0x0966));

  // Replace known names & surnames first for natural spelling
  for (const [rx, replacement] of COMMON_NAMES_MAP) {
    text = text.replace(rx, ` ${replacement} `);
  }

  // Transliterate any remaining Indic words
  const converted = text
    .split(/\s+/)
    .map((tok) => transliterateWord(tok))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

  // Merge split "Mahesh bhai" → "Maheshbhai"
  const merged = converted.replace(/\b([A-Za-z]+)\s+(bhai|ben)\b/gi, "$1$2");

  return toTitleCase(merged);
}

/**
 * Latin/Gujlish/Hinglish noise words that must NEVER appear inside a person's name.
 */
const NAME_STOPWORDS = new Set([
  // English commands & labels
  "add", "create", "new", "register", "save", "insert", "enter", "put", "make", "please", "plz",
  "karigar", "kaarigar", "artisan", "worker", "craftsman", "staff", "person", "member",
  "name", "naam", "full", "called", "with", "from", "for", "and", "the", "a", "an", "is", "of",
  "to", "in", "on", "at", "by", "this", "that", "one", "his", "her", "their", "our", "my",
  "phone", "mobile", "mob", "mobail", "mobayl", "fon", "cell", "contact", "call", "whatsapp",
  "number", "numbar", "nambar", "nanbar", "nabar", "nambara", "nmbr", "num", "no", "nos", "ph", "tel", "id",
  "aadhaar", "aadhar", "adhar", "adhaar", "aadhara", "card", "kard", "pan", "paan", "kyc",
  "address", "adres", "edres", "sarnamu", "sarnaam", "pata", "city", "shahar", "gam", "gaon",
  "pin", "pincode", "pincod", "pinkod", "code", "kod", "state", "rajya",
  "bank", "khata", "account", "ac", "upi", "ifsc", "gpay", "phonepe", "paytm",
  "ahmedabad", "amadavad", "amdavad", "rajkot", "surat", "vadodara", "baroda", "gandhinagar",
  "bhavnagar", "jamnagar", "junagadh", "anand", "mehsana", "morbi", "mumbai", "jaipur", "delhi", "gujarat",
  "specialty", "speciality", "specialist", "work", "craft", "type", "category", "role",
  // Gujarati / Gujlish command & filler words (after transliteration)
  "navo", "nava", "navi", "nvo", "nva", "nvi",
  "karo", "karone", "kari", "karido", "kardo", "karidyo", "kardyo", "karvu", "karva",
  "umero", "umerone", "umeri", "umeryo", "ed", "ad", "aid",
  "nakho", "nakhone", "nakhi", "banavo", "banavone", "banavi", "rakho", "rakhone",
  "aapo", "aapone", "lakhone", "lakho", "lakhi", "muko", "mukone",
  "ne", "na", "ni", "nu", "no", "thi", "ma", "pan", "to", "che", "chhe", "chho", "chhiye",
  "ane", "ek", "aa", "ee", "je", "ke", "mate", "nang", "ng", "kaam", "kam", "prakar",
  // Hindi / Hinglish command & filler words
  "naya", "naye", "nayi", "jodo", "jodone", "jod", "jode", "joden", "dalo", "daldo", "dal",
  "banao", "banado", "likho", "ko", "se", "me", "mein", "ka", "ki", "ke", "hai", "he", "hain",
  "aur", "bhi", "wala", "wale", "ji",
  // Jewellery / workshop craft keywords (belong in specialty, not name)
  "bangle", "bangles", "bangdi", "bangadi", "ring", "rings", "viti", "vinti",
  "necklace", "choker", "haar", "har", "earring", "earrings", "jhumka", "butti",
  "chain", "bracelet", "pendant", "coin", "mangalsutra",
  "casting", "kasting", "polishing", "polish", "setting", "seting",
  "filing", "fayling", "meenakari", "minakari", "kundan", "making", "meking",
  "hallmark", "qc", "quality", "gold", "silver", "diamond", "sonu", "sona", "chandi",
  "general", "gld", "crft",
]);

const COMMON_INDIAN_SURNAMES = new Set([
  "patel", "soni", "shah", "panchal", "mistry", "gajjar", "kansara", "rathod",
  "chauhan", "solanki", "parmar", "gohil", "mehta", "joshi", "vyas", "trivedi",
  "pandya", "dave", "bhatt", "thakor", "vaghela", "modi", "desai", "sharma",
  "verma", "gupta", "kumar", "singh", "yadav", "ahir", "jadeja", "dodiya",
  "limbachiya", "darji", "luhar", "suthar", "kumbhar", "prajapati", "purohit",
]);

/**
 * Extracts ONLY the clean English human name from any messy Gujarati/Hindi/English speech transcript.
 * Example: "એડ કરોને મેહુલભાઈ પટેલ મોબાઇલ નંબર 9825011122" → "Mehulbhai Patel"
 */
export function extractCleanPersonName(rawInput: string): string {
  const latin = transliterateIndicToEnglish(
    String(rawInput || "")
      .replace(/(?:\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}|\b\d{6,}\b/g, " ")
      .replace(/[,.:;|/\\'"()\-_+#*@!?]+/g, " ")
  );

  const tokens = latin
    .split(/\s+/)
    .map((t) => t.replace(/[^A-Za-z]/g, ""))
    .filter((t) => t.length >= 2);

  // Remove all command/filler/label/craft stopwords
  const candidates = tokens.filter((t) => !NAME_STOPWORDS.has(t.toLowerCase()));
  if (candidates.length === 0) return "";

  // Best heuristic: find "...bhai" / "...ben" (optionally followed by a surname or next word)
  const honorificIdx = candidates.findIndex((t) => /bhai$|ben$/i.test(t) && t.length >= 5);
  if (honorificIdx >= 0) {
    const first = candidates[honorificIdx];
    const next = candidates[honorificIdx + 1];
    if (next && (COMMON_INDIAN_SURNAMES.has(next.toLowerCase()) || candidates.length === 2)) {
      return toTitleCase(`${first} ${next}`);
    }
    return toTitleCase(first);
  }

  // Second heuristic: find a word immediately followed by a known Indian surname
  const surnameIdx = candidates.findIndex((t) => COMMON_INDIAN_SURNAMES.has(t.toLowerCase()));
  if (surnameIdx > 0) {
    return toTitleCase(`${candidates[surnameIdx - 1]} ${candidates[surnameIdx]}`);
  }

  // Fallback: take at most the first 2 clean candidate words
  return toTitleCase(candidates.slice(0, 2).join(" "));
}
