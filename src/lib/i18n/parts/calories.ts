/**
 * Words for one area of the app. Every key starts with 'cal.'. English is the source; `satisfies` makes the
 * typecheck fail when a language is missing a key. No imports here, so scripts/check-i18n.mjs can read the file.
 *
 * Here: the Calories page (eaten against the day's calories, and the last seven days).
 */

const en = {
  'cal.title': 'Calories',
  'cal.left': '{n} kcal left',
  'cal.over': '{n} kcal over',
  'cal.lighter': 'A lighter day: the day before was {n} kcal over.',
  'cal.waiting': 'Not counted yet: {n}',
  'cal.week': 'Last 7 days',
  'cal.line': 'The line is that day’s limit',
  'cal.dayA11y': '{day}: {eaten} of {target} kcal',
  'cal.soon': 'Your calories will show here soon.',
  'cal.open': 'Opens your calories',
  'cal.how': 'How this works',
  'cal.how1': 'Meals you tick and food photos you add are counted for you. Calories from a photo are an estimate.',
  'cal.how2': 'If you eat over by 100 kcal or more, L5 Coach makes the next day’s food and workout lighter at midnight. If a dietitian writes your plan, they decide.',
  'cal.how3': 'It never goes too low, and never more than two days in a row. It is not done in pregnancy, illness or with a health condition.',
};

type Same = Record<keyof typeof en, string>;

const ml = {
  'cal.title': 'കലോറി',
  'cal.left': '{n} kcal ബാക്കി',
  'cal.over': '{n} kcal കൂടുതൽ',
  'cal.lighter': 'ലഘുവായ ദിവസം: തലേന്ന് {n} kcal കൂടുതലായിരുന്നു.',
  'cal.waiting': 'ഇനിയും കണക്കാക്കാത്തത്: {n}',
  'cal.week': 'കഴിഞ്ഞ 7 ദിവസം',
  'cal.line': 'വര ആ ദിവസത്തെ പരിധിയാണ്',
  'cal.dayA11y': '{day}: {target} kcal-ൽ {eaten}',
  'cal.soon': 'നിങ്ങളുടെ കലോറി ഉടൻ ഇവിടെ കാണാം.',
  'cal.open': 'നിങ്ങളുടെ കലോറി തുറക്കുന്നു',
  'cal.how': 'ഇത് എങ്ങനെ പ്രവർത്തിക്കുന്നു',
  'cal.how1': 'നിങ്ങൾ ടിക് ചെയ്യുന്ന ഭക്ഷണവും ചേർക്കുന്ന ഫോട്ടോകളും തനിയെ കണക്കാക്കും. ഫോട്ടോയിലെ കലോറി ഒരു ഏകദേശ കണക്കാണ്.',
  'cal.how2': '100 kcal അല്ലെങ്കിൽ അതിൽ കൂടുതൽ അധികം കഴിച്ചാൽ, അർദ്ധരാത്രി L5 Coach അടുത്ത ദിവസത്തെ ഭക്ഷണവും വ്യായാമവും ലഘുവാക്കും. ഡയറ്റീഷ്യനാണ് പ്ലാൻ എഴുതുന്നതെങ്കിൽ അവർ തീരുമാനിക്കും.',
  'cal.how3': 'ഇത് ഒരിക്കലും വളരെ കുറയില്ല, തുടർച്ചയായി രണ്ട് ദിവസത്തിൽ കൂടുതലും ഇല്ല. ഗർഭകാലത്തോ അസുഖത്തിലോ ആരോഗ്യപ്രശ്നമുള്ളപ്പോഴോ ഇത് ചെയ്യില്ല.',
} satisfies Same;

const ta = {
  'cal.title': 'கலோரிகள்',
  'cal.left': '{n} kcal மீதம்',
  'cal.over': '{n} kcal அதிகம்',
  'cal.lighter': 'லேசான நாள்: முந்தைய நாள் {n} kcal அதிகமாக இருந்தது.',
  'cal.waiting': 'இன்னும் கணக்கிடாதவை: {n}',
  'cal.week': 'கடந்த 7 நாட்கள்',
  'cal.line': 'கோடு அந்த நாளின் வரம்பு',
  'cal.dayA11y': '{day}: {target} kcal-ல் {eaten}',
  'cal.soon': 'உங்கள் கலோரிகள் விரைவில் இங்கே தெரியும்.',
  'cal.open': 'உங்கள் கலோரிகளைத் திறக்கும்',
  'cal.how': 'இது எப்படி வேலை செய்கிறது',
  'cal.how1': 'நீங்கள் டிக் செய்யும் உணவுகளும் சேர்க்கும் உணவுப் படங்களும் தானாகக் கணக்கிடப்படும். படத்திலிருந்து வரும் கலோரிகள் ஒரு மதிப்பீடு.',
  'cal.how2': '100 kcal அல்லது அதற்கு மேல் அதிகமாகச் சாப்பிட்டால், நள்ளிரவில் L5 Coach அடுத்த நாளின் உணவையும் உடற்பயிற்சியையும் லேசாக்கும். உணவியல் நிபுணர் உங்கள் திட்டத்தை எழுதினால், அவர் முடிவு செய்வார்.',
  'cal.how3': 'இது ஒருபோதும் மிகவும் குறையாது, தொடர்ந்து இரண்டு நாட்களுக்கு மேல் இருக்காது. கர்ப்ப காலத்திலும், உடல்நலமில்லாதபோதும், உடல்நலப் பிரச்சினை இருந்தாலும் இது செய்யப்படாது.',
} satisfies Same;

const kn = {
  'cal.title': 'ಕ್ಯಾಲೊರಿ',
  'cal.left': '{n} kcal ಉಳಿದಿದೆ',
  'cal.over': '{n} kcal ಹೆಚ್ಚು',
  'cal.lighter': 'ಹಗುರವಾದ ದಿನ: ಹಿಂದಿನ ದಿನ {n} kcal ಹೆಚ್ಚಾಗಿತ್ತು.',
  'cal.waiting': 'ಇನ್ನೂ ಲೆಕ್ಕ ಹಾಕದವು: {n}',
  'cal.week': 'ಕಳೆದ 7 ದಿನಗಳು',
  'cal.line': 'ಗೆರೆ ಆ ದಿನದ ಮಿತಿ',
  'cal.dayA11y': '{day}: {target} kcal ನಲ್ಲಿ {eaten}',
  'cal.soon': 'ನಿಮ್ಮ ಕ್ಯಾಲೊರಿಗಳು ಶೀಘ್ರದಲ್ಲೇ ಇಲ್ಲಿ ಕಾಣುತ್ತವೆ.',
  'cal.open': 'ನಿಮ್ಮ ಕ್ಯಾಲೊರಿಗಳನ್ನು ತೆರೆಯುತ್ತದೆ',
  'cal.how': 'ಇದು ಹೇಗೆ ಕೆಲಸ ಮಾಡುತ್ತದೆ',
  'cal.how1': 'ನೀವು ಟಿಕ್ ಮಾಡುವ ಊಟ ಮತ್ತು ಸೇರಿಸುವ ಆಹಾರದ ಫೋಟೋಗಳನ್ನು ತಾನಾಗಿಯೇ ಲೆಕ್ಕ ಹಾಕಲಾಗುತ್ತದೆ. ಫೋಟೋದ ಕ್ಯಾಲೊರಿ ಒಂದು ಅಂದಾಜು.',
  'cal.how2': '100 kcal ಅಥವಾ ಅದಕ್ಕಿಂತ ಹೆಚ್ಚು ತಿಂದರೆ, ಮಧ್ಯರಾತ್ರಿ L5 Coach ಮರುದಿನದ ಊಟ ಮತ್ತು ವ್ಯಾಯಾಮವನ್ನು ಹಗುರಗೊಳಿಸುತ್ತದೆ. ಆಹಾರ ತಜ್ಞರು ನಿಮ್ಮ ಯೋಜನೆ ಬರೆದರೆ, ಅವರು ನಿರ್ಧರಿಸುತ್ತಾರೆ.',
  'cal.how3': 'ಇದು ಎಂದಿಗೂ ತುಂಬಾ ಕಡಿಮೆಯಾಗುವುದಿಲ್ಲ, ಸತತ ಎರಡು ದಿನಕ್ಕಿಂತ ಹೆಚ್ಚು ಇರುವುದಿಲ್ಲ. ಗರ್ಭಾವಸ್ಥೆ, ಅನಾರೋಗ್ಯ ಅಥವಾ ಆರೋಗ್ಯ ಸಮಸ್ಯೆ ಇದ್ದಾಗ ಇದನ್ನು ಮಾಡುವುದಿಲ್ಲ.',
} satisfies Same;

const te = {
  'cal.title': 'కేలరీలు',
  'cal.left': '{n} kcal మిగిలింది',
  'cal.over': '{n} kcal ఎక్కువ',
  'cal.lighter': 'తేలికైన రోజు: ముందు రోజు {n} kcal ఎక్కువైంది.',
  'cal.waiting': 'ఇంకా లెక్కించనివి: {n}',
  'cal.week': 'గత 7 రోజులు',
  'cal.line': 'గీత ఆ రోజు పరిమితి',
  'cal.dayA11y': '{day}: {target} kcalలో {eaten}',
  'cal.soon': 'మీ కేలరీలు త్వరలో ఇక్కడ కనిపిస్తాయి.',
  'cal.open': 'మీ కేలరీలను తెరుస్తుంది',
  'cal.how': 'ఇది ఎలా పనిచేస్తుంది',
  'cal.how1': 'మీరు టిక్ చేసే భోజనాలు, జోడించే ఆహార ఫోటోలు తానుగా లెక్కించబడతాయి. ఫోటో నుండి వచ్చే కేలరీలు ఒక అంచనా.',
  'cal.how2': '100 kcal లేదా అంతకంటే ఎక్కువ అదనంగా తింటే, అర్ధరాత్రి L5 Coach మరుసటి రోజు ఆహారాన్ని, వ్యాయామాన్ని తేలిక చేస్తుంది. డైటీషియన్ మీ ప్లాన్ రాస్తే, వారే నిర్ణయిస్తారు.',
  'cal.how3': 'ఇది ఎప్పుడూ మరీ తగ్గదు, వరుసగా రెండు రోజులకు మించి ఉండదు. గర్భధారణ, అనారోగ్యం లేదా ఆరోగ్య సమస్య ఉన్నప్పుడు ఇది చేయబడదు.',
} satisfies Same;

export const calories = { en, ml, ta, kn, te };
