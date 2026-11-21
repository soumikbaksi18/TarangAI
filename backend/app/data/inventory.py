"""The shop's shelf: one record per item, with its names in each language.

The live shelf is `INVENTORY`, loaded from SQLite at start-up (seeded from `_RAW` below on
the very first run). The merchant app adds and edits items through `services/shelf.py`,
which writes the database and this dict together, so the counter agent sees changes at once.

We never retrain a model per shop. Every SKU carries its own names in the major
languages plus romanised spellings, and the agent finds items with fuzzy search.
Languages without a hand-written name fall back to Sarvam Translate (cached).
"""

from dataclasses import dataclass, field

CORE_LANGS = ("hi-IN", "ta-IN", "kn-IN", "te-IN", "bn-IN", "mr-IN")


@dataclass
class Item:
    sku: str
    name: str
    emoji: str
    category: str
    unit: str  # kg | packet | piece | bottle | dozen | bunch | litre
    price: float  # per unit, INR
    stock: float
    pack: str = ""  # e.g. "500 ml", shown next to the name
    names: dict[str, str] = field(default_factory=dict)
    aliases: list[str] = field(default_factory=list)
    image: str = ""  # "/uploads/<file>" or an absolute URL; "" = built-in photo or emoji
    barcode: str = ""

    @property
    def in_stock(self) -> bool:
        return self.stock > 0


def _n(hi: str, ta: str, kn: str, te: str, bn: str, mr: str) -> dict[str, str]:
    return dict(zip(CORE_LANGS, (hi, ta, kn, te, bn, mr)))


# fmt: off
_RAW: list[tuple] = [
    # sku, name, emoji, category, unit, price, stock, pack, names, aliases
    # ---------------- Vegetables ----------------
    ("VEG001", "Tomato", "🍅", "Vegetables", "kg", 40, 18, "", _n("टमाटर", "தக்காளி", "ಟೊಮ್ಯಾಟೊ", "టమాటా", "টমেটো", "टोमॅटो"),
     ["tamatar", "tamatar", "thakkali", "takkali", "tomato", "tamata", "tometo", "tomatoes"]),
    ("VEG002", "Onion", "🧅", "Vegetables", "kg", 35, 25, "", _n("प्याज़", "வெங்காயம்", "ಈರುಳ್ಳಿ", "ఉల్లిపాయ", "পেঁয়াজ", "कांदा"),
     ["pyaz", "pyaaz", "piyaz", "vengayam", "eerulli", "ullipaya", "ulli", "peyaj", "kanda", "onions"]),
    ("VEG003", "Potato", "🥔", "Vegetables", "kg", 30, 30, "", _n("आलू", "உருளைக்கிழங்கு", "ಆಲೂಗಡ್ಡೆ", "బంగాళాదుంప", "আলু", "बटाटा"),
     ["aloo", "alu", "urulaikizhangu", "urulai", "aloogadde", "alugadde", "bangaladumpa", "batata", "potatoes"]),
    ("VEG004", "Green Chilli", "🌶️", "Vegetables", "kg", 80, 5, "", _n("हरी मिर्च", "பச்சை மிளகாய்", "ಹಸಿ ಮೆಣಸಿನಕಾಯಿ", "పచ్చి మిరపకాయ", "কাঁচা লঙ্কা", "हिरवी मिरची"),
     ["hari mirch", "mirchi", "pachai milagai", "milagai", "hasi menasinakai", "menasinakai", "pachi mirchi", "kacha lanka", "chilli", "chili"]),
    ("VEG005", "Ginger", "🫚", "Vegetables", "kg", 120, 4, "", _n("अदरक", "இஞ்சி", "ಶುಂಠಿ", "అల్లం", "আদা", "आले"),
     ["adrak", "inji", "shunti", "allam", "ada", "aale"]),
    ("VEG006", "Garlic", "🧄", "Vegetables", "kg", 200, 4, "", _n("लहसुन", "பூண்டு", "ಬೆಳ್ಳುಳ್ಳಿ", "వెల్లుల్లి", "রসুন", "लसूण"),
     ["lehsun", "lahsun", "poondu", "bellulli", "vellulli", "rasun", "lasun"]),
    ("VEG007", "Coriander Leaves", "🌿", "Vegetables", "bunch", 10, 20, "", _n("हरा धनिया", "கொத்தமல்லி", "ಕೊತ್ತಂಬರಿ ಸೊಪ್ಪು", "కొత్తిమీర", "ধনেপাতা", "कोथिंबीर"),
     ["dhaniya", "dhania", "kothamalli", "kothambari", "kothimeera", "dhonepata", "kothimbir", "cilantro", "coriander"]),
    ("VEG008", "Cabbage", "🥬", "Vegetables", "piece", 30, 10, "", _n("पत्ता गोभी", "முட்டைக்கோஸ்", "ಎಲೆಕೋಸು", "క్యాబేజీ", "বাঁধাকপি", "कोबी"),
     ["patta gobhi", "bandh gobhi", "muttaikose", "kosu", "elekosu", "bandhakopi", "kobi"]),
    ("VEG009", "Carrot", "🥕", "Vegetables", "kg", 60, 10, "", _n("गाजर", "கேரட்", "ಕ್ಯಾರೆಟ್", "క్యారెట్", "গাজর", "गाजर"),
     ["gajar", "carrots"]),
    ("VEG010", "Cauliflower", "🥦", "Vegetables", "piece", 40, 8, "", _n("फूलगोभी", "காலிஃபிளவர்", "ಹೂಕೋಸು", "కాలీఫ్లవర్", "ফুলকপি", "फुलकोबी"),
     ["phool gobhi", "gobhi", "gobi", "hookosu", "phulkopi", "flower"]),
    ("VEG011", "Lemon", "🍋", "Vegetables", "piece", 5, 60, "", _n("नींबू", "எலுமிச்சை", "ನಿಂಬೆಹಣ್ಣು", "నిమ్మకాయ", "লেবু", "लिंबू"),
     ["nimbu", "neembu", "elumichai", "nimbe", "nimbehannu", "nimmakaya", "lebu", "limbu", "lemons"]),
    ("VEG012", "Brinjal", "🍆", "Vegetables", "kg", 50, 8, "", _n("बैंगन", "கத்தரிக்காய்", "ಬದನೆಕಾಯಿ", "వంకాయ", "বেগুন", "वांगी"),
     ["baingan", "kathirikai", "badanekai", "vankaya", "begun", "vangi", "eggplant", "aubergine"]),
    ("VEG013", "Lady's Finger", "🫛", "Vegetables", "kg", 60, 6, "", _n("भिंडी", "வெண்டைக்காய்", "ಬೆಂಡೆಕಾಯಿ", "బెండకాయ", "ঢেঁড়স", "भेंडी"),
     ["bhindi", "vendakkai", "bendekai", "bendakaya", "dherosh", "bhendi", "okra", "ladies finger"]),
    # ---------------- Fruits ----------------
    ("FRT001", "Banana", "🍌", "Fruits", "dozen", 60, 10, "", _n("केला", "வாழைப்பழம்", "ಬಾಳೆಹಣ್ಣು", "అరటిపండు", "কলা", "केळी"),
     ["kela", "kele", "vazhaipazham", "balehannu", "aratipandu", "kola", "keli", "bananas"]),
    ("FRT002", "Apple", "🍎", "Fruits", "kg", 180, 8, "", _n("सेब", "ஆப்பிள்", "ಸೇಬು", "ఆపిల్", "আপেল", "सफरचंद"),
     ["seb", "sebu", "safarchand", "apples"]),
    ("FRT003", "Orange", "🍊", "Fruits", "kg", 100, 8, "", _n("संतरा", "ஆரஞ்சு", "ಕಿತ್ತಳೆ", "నారింజ", "কমলালেবু", "संत्रे"),
     ["santra", "santara", "kittale", "narinja", "komola", "santre", "oranges"]),
    ("FRT004", "Mango", "🥭", "Fruits", "kg", 150, 0, "", _n("आम", "மாம்பழம்", "ಮಾವಿನಹಣ್ಣು", "మామిడిపండు", "আম", "आंबा"),
     ["aam", "mambazham", "mavinahannu", "mamidi", "amba", "mangoes"]),
    # ---------------- Staples ----------------
    ("STP001", "Sona Masoori Rice", "🍚", "Staples", "kg", 60, 50, "", _n("चावल", "அரிசி", "ಅಕ್ಕಿ", "బియ్యం", "চাল", "तांदूळ"),
     ["chawal", "chaval", "arisi", "akki", "biyyam", "chal", "tandul", "sona masoori", "rice"]),
    ("STP002", "Basmati Rice", "🍚", "Staples", "kg", 120, 20, "", _n("बासमती चावल", "பாசுமதி அரிசி", "ಬಾಸ್ಮತಿ ಅಕ್ಕಿ", "బాస్మతి బియ్యం", "বাসমতী চাল", "बासमती तांदूळ"),
     ["basmati", "basmati chawal"]),
    ("STP003", "Wheat Flour (Atta)", "🌾", "Staples", "kg", 45, 40, "", _n("आटा", "கோதுமை மாவு", "ಗೋಧಿ ಹಿಟ್ಟು", "గోధుమ పిండి", "আটা", "गव्हाचे पीठ"),
     ["atta", "aata", "godhumai maavu", "godhi hittu", "godhuma pindi", "wheat", "flour", "kanik"]),
    ("STP004", "Toor Dal", "🫘", "Staples", "kg", 160, 20, "", _n("अरहर दाल", "துவரம் பருப்பு", "ತೊಗರಿ ಬೇಳೆ", "కందిపప్పు", "অড়হর ডাল", "तूरडाळ"),
     ["toor", "tuvar", "arhar", "dal", "daal", "thuvaram paruppu", "paruppu", "togari bele", "bele", "kandi pappu", "pappu", "turdal", "tur dal"]),
    ("STP005", "Moong Dal", "🫘", "Staples", "kg", 140, 15, "", _n("मूंग दाल", "பாசிப் பருப்பு", "ಹೆಸರು ಬೇಳೆ", "పెసరపప్పు", "মুগ ডাল", "मूगडाळ"),
     ["moong", "mung", "pasi paruppu", "hesaru bele", "pesara pappu", "mug dal"]),
    ("STP006", "Masoor Dal", "🫘", "Staples", "kg", 120, 15, "", _n("मसूर दाल", "மசூர் பருப்பு", "ಮಸೂರ್ ಬೇಳೆ", "మసూర్ పప్పు", "মসুর ডাল", "मसूर डाळ"),
     ["masoor", "masur", "red lentil", "musur dal"]),
    ("STP007", "Sugar", "🫙", "Staples", "kg", 45, 30, "", _n("चीनी", "சர்க்கரை", "ಸಕ್ಕರೆ", "చక్కెర", "চিনি", "साखर"),
     ["cheeni", "chini", "shakkar", "sakkarai", "sakkare", "chakkera", "sakhar"]),
    ("STP008", "Salt", "🧂", "Staples", "packet", 25, 30, "1 kg", _n("नमक", "உப்பு", "ಉಪ್ಪು", "ఉప్పు", "নুন", "मीठ"),
     ["namak", "uppu", "nun", "lobon", "meeth", "tata salt"]),
    ("STP009", "Sunflower Oil", "🌻", "Staples", "litre", 160, 20, "1 L pouch", _n("सूरजमुखी तेल", "சூரியகாந்தி எண்ணெய்", "ಸೂರ್ಯಕಾಂತಿ ಎಣ್ಣೆ", "పొద్దుతిరుగుడు నూనె", "সূর্যমুখী তেল", "सूर्यफूल तेल"),
     ["oil", "tel", "ennai", "enne", "nune", "refined oil", "sunflower", "cooking oil"]),
    ("STP010", "Mustard Oil", "🛢️", "Staples", "litre", 180, 10, "1 L bottle", _n("सरसों का तेल", "கடுகு எண்ணெய்", "ಸಾಸಿವೆ ಎಣ್ಣೆ", "ఆవ నూనె", "সরষের তেল", "मोहरीचे तेल"),
     ["sarson", "sarson ka tel", "sorsher tel", "kadugu ennai", "sasive enne"]),
    ("STP011", "Poha", "🥣", "Staples", "kg", 60, 10, "", _n("पोहा", "அவல்", "ಅವಲಕ್ಕಿ", "అటుకులు", "চিড়ে", "पोहे"),
     ["aval", "avalakki", "atukulu", "chire", "chira", "pohe", "flattened rice"]),
    ("STP012", "Rava (Sooji)", "🥣", "Staples", "kg", 50, 10, "", _n("सूजी", "ரவை", "ರವೆ", "రవ్వ", "সুজি", "रवा"),
     ["suji", "sooji", "rava", "ravai", "rave", "semolina"]),
    # ---------------- Dairy & Bakery ----------------
    ("DRY001", "Milk", "🥛", "Dairy", "packet", 30, 40, "500 ml", _n("दूध", "பால்", "ಹಾಲು", "పాలు", "দুধ", "दूध"),
     ["doodh", "dudh", "paal", "haalu", "halu", "palu", "nandini", "amul milk"]),
    ("DRY002", "Curd", "🥣", "Dairy", "packet", 35, 20, "400 g", _n("दही", "தயிர்", "ಮೊಸರು", "పెరుగు", "দই", "दही"),
     ["dahi", "thayir", "mosaru", "perugu", "doi", "yogurt", "yoghurt"]),
    ("DRY003", "Paneer", "🧀", "Dairy", "packet", 90, 10, "200 g", _n("पनीर", "பன்னீர்", "ಪನೀರ್", "పనీర్", "পনির", "पनीर"),
     ["cottage cheese", "ponir"]),
    ("DRY004", "Butter", "🧈", "Dairy", "packet", 58, 12, "100 g", _n("मक्खन", "வெண்ணெய்", "ಬೆಣ್ಣೆ", "వెన్న", "মাখন", "लोणी"),
     ["makhan", "makkhan", "vennai", "benne", "venna", "makhon", "loni", "amul butter"]),
    ("DRY005", "Eggs", "🥚", "Dairy", "dozen", 84, 10, "", _n("अंडे", "முட்டை", "ಮೊಟ್ಟೆ", "గుడ్లు", "ডিম", "अंडी"),
     ["anda", "ande", "muttai", "motte", "gudlu", "guddu", "dim", "andi", "egg"]),
    ("DRY006", "Bread", "🍞", "Dairy", "packet", 45, 15, "400 g", _n("ब्रेड", "ரொட்டி", "ಬ್ರೆಡ್", "బ్రెడ్", "পাউরুটি", "ब्रेड"),
     ["double roti", "pav", "rotti", "pauruti", "pau ruti"]),
    # ---------------- Snacks ----------------
    ("SNK001", "Potato Chips (Salted)", "🍟", "Snacks", "packet", 20, 30, "52 g", _n("आलू चिप्स", "உருளைக்கிழங்கு சிப்ஸ்", "ಆಲೂಗಡ್ಡೆ ಚಿಪ್ಸ್", "బంగాళాదుంప చిప్స్", "আলুর চিপস", "बटाटा चिप्स"),
     ["chips", "lays", "lay's", "wafers", "potato chips", "salted chips"]),
    ("SNK002", "Masala Chips", "🍟", "Snacks", "packet", 20, 30, "52 g", _n("मसाला चिप्स", "மசாலா சிப்ஸ்", "ಮಸಾಲ ಚಿಪ್ಸ್", "మసాలా చిప్స్", "মশলা চিপস", "मसाला चिप्स"),
     ["masala chips", "magic masala", "blue lays", "spicy chips"]),
    ("SNK003", "Kurkure", "🌽", "Snacks", "packet", 20, 25, "75 g", _n("कुरकुरे", "குர்குரே", "ಕುರ್ಕುರೆ", "కుర్కురే", "কুরকুরে", "कुरकुरे"),
     ["kurkure", "kurkurey"]),
    ("SNK004", "Parle-G Biscuits", "🍪", "Snacks", "packet", 10, 50, "", _n("पारले-जी बिस्किट", "பார்லே-ஜி பிஸ்கட்", "ಪಾರ್ಲೆ-ಜಿ ಬಿಸ್ಕತ್ತು", "పార్లే-జి బిస్కెట్", "পার্লে-জি বিস্কুট", "पारले-जी बिस्किट"),
     ["parle", "parle g", "biscuit", "biskut", "biscuits", "glucose biscuit"]),
    ("SNK005", "Bourbon Biscuits", "🍪", "Snacks", "packet", 30, 20, "", _n("बॉर्बन बिस्किट", "போர்பன் பிஸ்கட்", "ಬೌರ್ಬನ್ ಬಿಸ್ಕತ್ತು", "బోర్బన్ బిస్కెట్", "বোর্বন বিস্কুট", "बोर्बन बिस्किट"),
     ["bourbon", "chocolate biscuit", "cream biscuit"]),
    ("SNK006", "Aloo Bhujia", "🥨", "Snacks", "packet", 50, 15, "200 g", _n("आलू भुजिया", "ஆலு புஜியா", "ಆಲೂ ಭುಜಿಯಾ", "ఆలూ భుజియా", "আলু ভুজিয়া", "आलू भुजिया"),
     ["bhujia", "namkeen", "mixture", "haldiram"]),
    ("SNK007", "Maggi Noodles", "🍜", "Snacks", "packet", 14, 40, "70 g", _n("मैगी नूडल्स", "மேகி நூடுல்ஸ்", "ಮ್ಯಾಗಿ ನೂಡಲ್ಸ್", "మ్యాగీ నూడుల్స్", "ম্যাগি নুডলস", "मॅगी नूडल्स"),
     ["maggi", "maggie", "noodles", "instant noodles"]),
    # ---------------- Cold drinks & beverages ----------------
    ("BEV001", "Coca-Cola", "🥤", "Beverages", "bottle", 40, 24, "750 ml", _n("कोका-कोला", "கோகா-கோலா", "ಕೋಕಾ-ಕೋಲಾ", "కోకా-కోలా", "কোকা-কোলা", "कोका-कोला"),
     ["coke", "coca cola", "cola", "cold drink", "thanda"]),
    ("BEV002", "Pepsi", "🥤", "Beverages", "bottle", 40, 24, "750 ml", _n("पेप्सी", "பெப்சி", "ಪೆಪ್ಸಿ", "పెప్సీ", "পেপসি", "पेप्सी"),
     ["pepsi", "cold drink"]),
    ("BEV003", "Thums Up", "🥤", "Beverages", "bottle", 40, 24, "750 ml", _n("थम्स अप", "தம்ஸ் அப்", "ಥಮ್ಸ್ ಅಪ್", "థమ్స్ అప్", "থামস আপ", "थम्स अप"),
     ["thums up", "thumbs up", "thumsup"]),
    ("BEV004", "Sprite", "🥤", "Beverages", "bottle", 40, 0, "750 ml", _n("स्प्राइट", "ஸ்ப்ரைட்", "ಸ್ಪ್ರೈಟ್", "స్ప్రైట్", "স্প্রাইট", "स्प्राइट"),
     ["sprite", "7up", "seven up", "lemon soda"]),
    ("BEV005", "Frooti Mango Drink", "🧃", "Beverages", "piece", 20, 30, "200 ml", _n("फ्रूटी", "ஃப்ரூட்டி", "ಫ್ರೂಟಿ", "ఫ్రూటీ", "ফ্রুটি", "फ्रूटी"),
     ["frooti", "maaza", "mango drink", "mango juice", "juice"]),
    ("BEV006", "Packaged Water", "💧", "Beverages", "bottle", 20, 48, "1 L", _n("पानी की बोतल", "தண்ணீர் பாட்டில்", "ನೀರಿನ ಬಾಟಲಿ", "నీళ్ల బాటిల్", "জলের বোতল", "पाण्याची बाटली"),
     ["paani", "pani", "water", "bisleri", "thanni", "thanneer", "neeru", "neellu", "jol", "water bottle"]),
    ("BEV007", "Tea Powder", "🍵", "Beverages", "packet", 140, 15, "250 g", _n("चाय पत्ती", "டீ தூள்", "ಟೀ ಪುಡಿ", "టీ పొడి", "চা পাতা", "चहा पावडर"),
     ["chai", "chai patti", "tea", "chaha", "cha", "tea leaves"]),
    ("BEV008", "Instant Coffee", "☕", "Beverages", "packet", 160, 10, "50 g", _n("कॉफ़ी", "காபி", "ಕಾಫಿ", "కాఫీ", "কফি", "कॉफी"),
     ["coffee", "kaapi", "kapi", "nescafe", "bru"]),
    # ---------------- Chocolates & sweets ----------------
    ("CHO001", "Dairy Milk Chocolate", "🍫", "Chocolates", "piece", 40, 30, "", _n("डेयरी मिल्क चॉकलेट", "டெய்ரி மில்க் சாக்லேட்", "ಡೈರಿ ಮಿಲ್ಕ್ ಚಾಕೊಲೇಟ್", "డైరీ మిల్క్ చాక్లెట్", "ডেয়ারি মিল্ক চকলেট", "डेअरी मिल्क चॉकलेट"),
     ["dairy milk", "chocolate", "cadbury", "choclate", "chocolates"]),
    ("CHO002", "KitKat", "🍫", "Chocolates", "piece", 25, 30, "", _n("किटकैट", "கிட்கேட்", "ಕಿಟ್‌ಕ್ಯಾಟ್", "కిట్‌క్యాట్", "কিটক্যাট", "किटकॅट"),
     ["kitkat", "kit kat"]),
    ("CHO003", "5 Star", "🍫", "Chocolates", "piece", 10, 40, "", _n("फाइव स्टार", "ஃபைவ் ஸ்டார்", "ಫೈವ್ ಸ್ಟಾರ್", "ఫైవ్ స్టార్", "ফাইভ স্টার", "फाइव्ह स्टार"),
     ["five star", "5 star", "fivestar"]),
    ("CHO004", "Eclairs Toffee", "🍬", "Chocolates", "piece", 2, 200, "", _n("एक्लेयर्स टॉफ़ी", "எக்ளேர்ஸ் டாஃபி", "ಎಕ್ಲೇರ್ಸ್ ಟಾಫಿ", "ఎక్లెయిర్స్ టాఫీ", "এক্লেয়ার্স টফি", "एक्लेअर्स टॉफी"),
     ["toffee", "eclairs", "candy", "toffees"]),
    ("CHO005", "Gems", "🍬", "Chocolates", "packet", 10, 40, "", _n("जेम्स", "ஜெம்ஸ்", "ಜೆಮ್ಸ್", "జెమ్స్", "জেমস", "जेम्स"),
     ["gems", "jems"]),
    # ---------------- Household ----------------
    ("HH001", "Bath Soap", "🧼", "Household", "piece", 40, 30, "100 g", _n("नहाने का साबुन", "குளியல் சோப்பு", "ಸ್ನಾನದ ಸೋಪು", "స్నానం సబ్బు", "স্নানের সাবান", "आंघोळीचा साबण"),
     ["sabun", "soap", "sabbu", "soppu", "sopu", "saban", "lux", "dettol soap"]),
    ("HH002", "Detergent Powder", "🫧", "Household", "packet", 120, 15, "1 kg", _n("कपड़े धोने का पाउडर", "சலவைத் தூள்", "ಬಟ್ಟೆ ಸೋಪಿನ ಪುಡಿ", "బట్టల సబ్బు పొడి", "কাপড় কাচার পাউডার", "कपडे धुण्याची पावडर"),
     ["surf", "detergent", "washing powder", "tide", "rin", "surf excel"]),
    ("HH003", "Toothpaste", "🪥", "Household", "piece", 55, 20, "100 g", _n("टूथपेस्ट", "பற்பசை", "ಟೂತ್‌ಪೇಸ್ಟ್", "టూత్‌పేస్ట్", "টুথপেস্ট", "टूथपेस्ट"),
     ["colgate", "paste", "manjan", "tooth paste"]),
    ("HH004", "Matchbox", "🔥", "Household", "piece", 2, 100, "", _n("माचिस", "தீப்பெட்டி", "ಬೆಂಕಿಪೊಟ್ಟಣ", "అగ్గిపెట్టె", "দেশলাই", "काडेपेटी"),
     ["machis", "match box", "theepetti", "benki potna", "aggipette", "deshlai", "kadepeti", "matches"]),
    ("HH005", "Agarbatti", "🪔", "Household", "packet", 30, 20, "", _n("अगरबत्ती", "ஊதுபத்தி", "ಊದುಬತ್ತಿ", "అగరబత్తి", "ধূপকাঠি", "अगरबत्ती"),
     ["agarbathi", "incense", "oodhubathi", "udubatti", "dhoop", "dhupkathi"]),
    # ---------------- Spices ----------------
    ("SPC001", "Turmeric Powder", "🟡", "Spices", "packet", 30, 20, "100 g", _n("हल्दी", "மஞ்சள் தூள்", "ಅರಿಶಿನ ಪುಡಿ", "పసుపు", "হলুদ গুঁড়ো", "हळद"),
     ["haldi", "manjal", "manjal thool", "arishina", "arisina", "pasupu", "holud", "halad", "turmeric"]),
    ("SPC002", "Red Chilli Powder", "🌶️", "Spices", "packet", 40, 20, "100 g", _n("लाल मिर्च पाउडर", "மிளகாய்த் தூள்", "ಖಾರದ ಪುಡಿ", "కారం పొడి", "লঙ্কা গুঁড়ো", "लाल तिखट"),
     ["mirchi powder", "lal mirch", "milagai thool", "khara pudi", "karam", "lanka guro", "tikhat", "chilli powder"]),
    ("SPC003", "Garam Masala", "🫙", "Spices", "packet", 45, 15, "50 g", _n("गरम मसाला", "கரம் மசாலா", "ಗರಂ ಮಸಾಲ", "గరం మసాలా", "গরম মশলা", "गरम मसाला"),
     ["garam masala", "masala"]),
    ("SPC004", "Cumin Seeds (Jeera)", "🫙", "Spices", "packet", 50, 15, "100 g", _n("जीरा", "சீரகம்", "ಜೀರಿಗೆ", "జీలకర్ర", "জিরে", "जिरे"),
     ["jeera", "jira", "seeragam", "jeerige", "jeelakarra", "jire", "cumin"]),
]
# fmt: on

SEED: list[Item] = [
    Item(sku=sku, name=name, emoji=emoji, category=category, unit=unit,
         price=float(price), stock=float(stock), pack=pack, names=names, aliases=aliases)
    for sku, name, emoji, category, unit, price, stock, pack, names, aliases in _RAW
]

# The categories a new shop starts with; merchants can add their own.
DEFAULT_CATEGORIES = list(dict.fromkeys(item.category for item in SEED))

INVENTORY: dict[str, Item] = {}


def _item_from_row(row: dict) -> Item:
    return Item(
        sku=row["sku"], name=row["name"], emoji=row["emoji"] or "📦", category=row["category"],
        unit=row["unit"], price=float(row["price"]), stock=float(row["stock"]), pack=row["pack"] or "",
        names=row["names"] or {}, aliases=row["aliases"] or [], image=row["image"] or "", barcode=row["barcode"] or "",
    )


def item_row(item: Item, position: int = 0) -> dict:
    return {
        "sku": item.sku, "name": item.name, "emoji": item.emoji, "category": item.category, "unit": item.unit,
        "price": item.price, "stock": item.stock, "pack": item.pack, "names": item.names,
        "aliases": item.aliases, "image": item.image, "barcode": item.barcode, "position": position,
    }


def load() -> None:
    """(Re)load the shelf from the database, seeding it with the built-in catalogue on first run."""
    from app.core import db  # local import: keep this module importable without touching disk

    rows = db.load_items()
    if not rows:
        db.upsert_items([item_row(item, i) for i, item in enumerate(SEED)])
        rows = db.load_items()
    INVENTORY.clear()
    for row in rows:
        INVENTORY[row["sku"]] = _item_from_row(row)


def categories() -> list[str]:
    return list(dict.fromkeys([*DEFAULT_CATEGORIES, *(item.category for item in INVENTORY.values())]))


load()

# Units, localised for the languages we hand-wrote names in.
UNIT_NAMES: dict[str, dict[str, str]] = {
    "kg": {"en-IN": "kg", "hi-IN": "किलो", "ta-IN": "கிலோ", "kn-IN": "ಕೆಜಿ", "te-IN": "కిలో", "bn-IN": "কেজি", "mr-IN": "किलो"},
    "g": {"en-IN": "g", "hi-IN": "ग्राम", "ta-IN": "கிராம்", "kn-IN": "ಗ್ರಾಂ", "te-IN": "గ్రాము", "bn-IN": "গ্রাম", "mr-IN": "ग्रॅम"},
    "packet": {"en-IN": "packet", "hi-IN": "पैकेट", "ta-IN": "பாக்கெட்", "kn-IN": "ಪ್ಯಾಕೆಟ್", "te-IN": "ప్యాకెట్", "bn-IN": "প্যাকেট", "mr-IN": "पाकीट"},
    "piece": {"en-IN": "pc", "hi-IN": "पीस", "ta-IN": "எண்ணம்", "kn-IN": "ಪೀಸ್", "te-IN": "ముక్క", "bn-IN": "পিস", "mr-IN": "नग"},
    "bottle": {"en-IN": "bottle", "hi-IN": "बोतल", "ta-IN": "பாட்டில்", "kn-IN": "ಬಾಟಲಿ", "te-IN": "బాటిల్", "bn-IN": "বোতল", "mr-IN": "बाटली"},
    "dozen": {"en-IN": "dozen", "hi-IN": "दर्जन", "ta-IN": "டஜன்", "kn-IN": "ಡಜನ್", "te-IN": "డజను", "bn-IN": "ডজন", "mr-IN": "डझन"},
    "bunch": {"en-IN": "bunch", "hi-IN": "गड्डी", "ta-IN": "கட்டு", "kn-IN": "ಕಟ್ಟು", "te-IN": "కట్ట", "bn-IN": "আঁটি", "mr-IN": "जुडी"},
    "litre": {"en-IN": "L", "hi-IN": "लीटर", "ta-IN": "லிட்டர்", "kn-IN": "ಲೀಟರ್", "te-IN": "లీటరు", "bn-IN": "লিটার", "mr-IN": "लिटर"},
}

UNITS = [u for u in UNIT_NAMES if u != "g"]  # "g" only labels sub-kilo quantities

# Quantities that can be fractional (sold loose by weight/volume)
FRACTIONAL_UNITS = {"kg", "litre"}
