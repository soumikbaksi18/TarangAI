"""Languages TarangAI can listen, translate and speak in (Sarvam's 11 TTS languages)."""

from dataclasses import dataclass, field


@dataclass(frozen=True)
class Language:
    code: str
    name: str
    native: str
    greeting: str
    labels: dict[str, str] = field(default_factory=dict)


_L = Language

LANGUAGES: dict[str, Language] = {
    lang.code: lang
    for lang in [
        _L("en-IN", "English", "English", "Hello",
           {"basket": "Your basket", "total": "Total", "pay": "Scan to pay", "paid": "Payment received",
            "speak": "Tap and speak", "listening": "Listening…", "items": "items"}),
        _L("hi-IN", "Hindi", "हिन्दी", "नमस्ते",
           {"basket": "आपकी टोकरी", "total": "कुल", "pay": "भुगतान के लिए स्कैन करें", "paid": "भुगतान प्राप्त हुआ",
            "speak": "टैप करें और बोलें", "listening": "सुन रहा हूँ…", "items": "सामान"}),
        _L("ta-IN", "Tamil", "தமிழ்", "வணக்கம்",
           {"basket": "உங்கள் கூடை", "total": "மொத்தம்", "pay": "பணம் செலுத்த ஸ்கேன் செய்யுங்கள்",
            "paid": "பணம் பெறப்பட்டது", "speak": "தட்டிப் பேசுங்கள்", "listening": "கேட்கிறேன்…", "items": "பொருட்கள்"}),
        _L("kn-IN", "Kannada", "ಕನ್ನಡ", "ನಮಸ್ಕಾರ",
           {"basket": "ನಿಮ್ಮ ಬುಟ್ಟಿ", "total": "ಒಟ್ಟು", "pay": "ಪಾವತಿಸಲು ಸ್ಕ್ಯಾನ್ ಮಾಡಿ", "paid": "ಪಾವತಿ ಸ್ವೀಕರಿಸಲಾಗಿದೆ",
            "speak": "ಒತ್ತಿ ಮಾತನಾಡಿ", "listening": "ಕೇಳುತ್ತಿದ್ದೇನೆ…", "items": "ವಸ್ತುಗಳು"}),
        _L("te-IN", "Telugu", "తెలుగు", "నమస్కారం",
           {"basket": "మీ బుట్ట", "total": "మొత్తం", "pay": "చెల్లించడానికి స్కాన్ చేయండి", "paid": "చెల్లింపు అందింది",
            "speak": "నొక్కి మాట్లాడండి", "listening": "వింటున్నాను…", "items": "వస్తువులు"}),
        _L("bn-IN", "Bengali", "বাংলা", "নমস্কার",
           {"basket": "আপনার ঝুড়ি", "total": "মোট", "pay": "পেমেন্ট করতে স্ক্যান করুন", "paid": "পেমেন্ট পাওয়া গেছে",
            "speak": "ট্যাপ করে বলুন", "listening": "শুনছি…", "items": "জিনিস"}),
        _L("mr-IN", "Marathi", "मराठी", "नमस्कार",
           {"basket": "तुमची टोपली", "total": "एकूण", "pay": "पैसे देण्यासाठी स्कॅन करा", "paid": "पेमेंट मिळाले",
            "speak": "टॅप करा आणि बोला", "listening": "ऐकत आहे…", "items": "वस्तू"}),
        _L("gu-IN", "Gujarati", "ગુજરાતી", "નમસ્તે",
           {"basket": "તમારી ટોપલી", "total": "કુલ", "pay": "ચુકવણી માટે સ્કેન કરો", "paid": "ચુકવણી મળી",
            "speak": "ટેપ કરો અને બોલો", "listening": "સાંભળી રહ્યો છું…", "items": "વસ્તુઓ"}),
        _L("ml-IN", "Malayalam", "മലയാളം", "നമസ്കാരം",
           {"basket": "നിങ്ങളുടെ കൂട", "total": "ആകെ", "pay": "പണമടയ്ക്കാൻ സ്കാൻ ചെയ്യുക", "paid": "പണം ലഭിച്ചു",
            "speak": "ടാപ്പ് ചെയ്ത് സംസാരിക്കൂ", "listening": "കേൾക്കുന്നു…", "items": "സാധനങ്ങൾ"}),
        _L("pa-IN", "Punjabi", "ਪੰਜਾਬੀ", "ਸਤ ਸ੍ਰੀ ਅਕਾਲ",
           {"basket": "ਤੁਹਾਡੀ ਟੋਕਰੀ", "total": "ਕੁੱਲ", "pay": "ਭੁਗਤਾਨ ਲਈ ਸਕੈਨ ਕਰੋ", "paid": "ਭੁਗਤਾਨ ਮਿਲ ਗਿਆ",
            "speak": "ਟੈਪ ਕਰੋ ਤੇ ਬੋਲੋ", "listening": "ਸੁਣ ਰਿਹਾ ਹਾਂ…", "items": "ਚੀਜ਼ਾਂ"}),
        _L("od-IN", "Odia", "ଓଡ଼ିଆ", "ନମସ୍କାର",
           {"basket": "ଆପଣଙ୍କ ଟୋକେଇ", "total": "ମୋଟ", "pay": "ପେମେଣ୍ଟ ପାଇଁ ସ୍କାନ କରନ୍ତୁ", "paid": "ପେମେଣ୍ଟ ମିଳିଲା",
            "speak": "ଟାପ କରି କୁହନ୍ତୁ", "listening": "ଶୁଣୁଛି…", "items": "ଜିନିଷ"}),
    ]
}

DEFAULT_CUSTOMER_LANG = "en-IN"


def is_supported(code: str | None) -> bool:
    return bool(code) and code in LANGUAGES


def language_name(code: str | None) -> str:
    if code and code in LANGUAGES:
        return LANGUAGES[code].name
    return "English"
