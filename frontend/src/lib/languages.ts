import type { Message } from "./types";

export interface LangInfo {
  code: string;
  name: string;
  native: string;
  greeting: string;
  labels: {
    basket: string;
    total: string;
    pay: string;
    paid: string;
    speak: string;
    listening: string;
    items: string;
  };
}

const L = (
  code: string,
  name: string,
  native: string,
  greeting: string,
  [basket, total, pay, paid, speak, listening, items]: string[],
): LangInfo => ({ code, name, native, greeting, labels: { basket, total, pay, paid, speak, listening, items } });

export const LANGS: LangInfo[] = [
  L("en-IN", "English", "English", "Hello", ["Your basket", "Total", "Scan to pay", "Payment received", "Tap and speak", "Listening…", "items"]),
  L("hi-IN", "Hindi", "हिन्दी", "नमस्ते", ["आपकी टोकरी", "कुल", "भुगतान के लिए स्कैन करें", "भुगतान प्राप्त हुआ", "टैप करें और बोलें", "सुन रहा हूँ…", "सामान"]),
  L("ta-IN", "Tamil", "தமிழ்", "வணக்கம்", ["உங்கள் கூடை", "மொத்தம்", "பணம் செலுத்த ஸ்கேன் செய்யுங்கள்", "பணம் பெறப்பட்டது", "தட்டிப் பேசுங்கள்", "கேட்கிறேன்…", "பொருட்கள்"]),
  L("kn-IN", "Kannada", "ಕನ್ನಡ", "ನಮಸ್ಕಾರ", ["ನಿಮ್ಮ ಬುಟ್ಟಿ", "ಒಟ್ಟು", "ಪಾವತಿಸಲು ಸ್ಕ್ಯಾನ್ ಮಾಡಿ", "ಪಾವತಿ ಸ್ವೀಕರಿಸಲಾಗಿದೆ", "ಒತ್ತಿ ಮಾತನಾಡಿ", "ಕೇಳುತ್ತಿದ್ದೇನೆ…", "ವಸ್ತುಗಳು"]),
  L("te-IN", "Telugu", "తెలుగు", "నమస్కారం", ["మీ బుట్ట", "మొత్తం", "చెల్లించడానికి స్కాన్ చేయండి", "చెల్లింపు అందింది", "నొక్కి మాట్లాడండి", "వింటున్నాను…", "వస్తువులు"]),
  L("bn-IN", "Bengali", "বাংলা", "নমস্কার", ["আপনার ঝুড়ি", "মোট", "পেমেন্ট করতে স্ক্যান করুন", "পেমেন্ট পাওয়া গেছে", "ট্যাপ করে বলুন", "শুনছি…", "জিনিস"]),
  L("mr-IN", "Marathi", "मराठी", "नमस्कार", ["तुमची टोपली", "एकूण", "पैसे देण्यासाठी स्कॅन करा", "पेमेंट मिळाले", "टॅप करा आणि बोला", "ऐकत आहे…", "वस्तू"]),
  L("gu-IN", "Gujarati", "ગુજરાતી", "નમસ્તે", ["તમારી ટોપલી", "કુલ", "ચુકવણી માટે સ્કેન કરો", "ચુકવણી મળી", "ટેપ કરો અને બોલો", "સાંભળી રહ્યો છું…", "વસ્તુઓ"]),
  L("ml-IN", "Malayalam", "മലയാളം", "നമസ്കാരം", ["നിങ്ങളുടെ കൂട", "ആകെ", "പണമടയ്ക്കാൻ സ്കാൻ ചെയ്യുക", "പണം ലഭിച്ചു", "ടാപ്പ് ചെയ്ത് സംസാരിക്കൂ", "കേൾക്കുന്നു…", "സാധനങ്ങൾ"]),
  L("pa-IN", "Punjabi", "ਪੰਜਾਬੀ", "ਸਤ ਸ੍ਰੀ ਅਕਾਲ", ["ਤੁਹਾਡੀ ਟੋਕਰੀ", "ਕੁੱਲ", "ਭੁਗਤਾਨ ਲਈ ਸਕੈਨ ਕਰੋ", "ਭੁਗਤਾਨ ਮਿਲ ਗਿਆ", "ਟੈਪ ਕਰੋ ਤੇ ਬੋਲੋ", "ਸੁਣ ਰਿਹਾ ਹਾਂ…", "ਚੀਜ਼ਾਂ"]),
  L("od-IN", "Odia", "ଓଡ଼ିଆ", "ନମସ୍କାର", ["ଆପଣଙ୍କ ଟୋକେଇ", "ମୋଟ", "ପେମେଣ୍ଟ ପାଇଁ ସ୍କାନ କରନ୍ତୁ", "ପେମେଣ୍ଟ ମିଳିଲା", "ଟାପ କରି କୁହନ୍ତୁ", "ଶୁଣୁଛି…", "ଜିନିଷ"]),
];

export const LANG_BY_CODE: Record<string, LangInfo> = Object.fromEntries(LANGS.map((l) => [l.code, l]));

export const lang = (code: string | null | undefined): LangInfo => LANG_BY_CODE[code ?? "en-IN"] ?? LANG_BY_CODE["en-IN"];

/** A message's text in the viewer's language, if we have it. */
export function textIn(m: Message, code: string): string | null {
  if (m.lang === code) return m.text;
  return m.translations[code] ?? null;
}

export const rupees = (n: number) =>
  `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
