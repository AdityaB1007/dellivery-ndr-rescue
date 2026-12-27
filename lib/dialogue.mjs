export const languages = ['en', 'hinglish', 'hi', 'ta'];
const reasons = ['CUSTOMER_NOT_REACHABLE', 'ADDRESS_ISSUE', 'COD_NOT_READY', 'CUSTOMER_REFUSED', 'FUTURE_DELIVERY_REQUESTED'];
export const actionNames = ['reattempt', 'address_update', 'prepaid', 'rto'];
const copy = {
  en: {
    open: ['We couldn’t reach you for delivery. Which day and time would work?', 'We had trouble finding the delivery address. Please share the house or street, a landmark, and the six-digit pincode.', 'The courier couldn’t collect cash. Would you like to pay online or choose another delivery slot?', 'The delivery was declined. Would you like us to try again or return it?', 'You asked for a later delivery. Which day and time would work?'],
    choose: 'You can reply in English, Hinglish, हिन्दी or தமிழ்.',
    ask: 'Would you like to reschedule, correct your address, pay online, or return the shipment?',
    slot: 'Which day and slot would work: morning, afternoon, or evening? We can deliver today through the next three days, excluding Sundays.',
    address: 'Please share the house or street address, a landmark, and a six-digit pincode.',
    pin: 'That pincode is invalid or outside our delivery area. Please send a serviceable six-digit pincode.',
    confirm: 'Please confirm', answer: 'Reply yes to confirm or tell me what to change.',
    labels: ['Re-attempt', 'Correct the address', 'Switch to prepaid. The delivery system will send the payment link', 'Return the shipment'],
    done: ['Your delivery re-attempt is scheduled', 'Your delivery address has been updated', 'Your shipment is set to prepaid. The delivery system will send the payment link', 'Your return has been confirmed'],
    opted: 'You’re opted out. We’ll send no further messages.',
    abuse: 'I’ll close this chat now. If you still need help with the shipment, please contact the delivery desk.',
    redirect: 'I can help with this delivery. Would you like to change the delivery slot, correct the address, or return it?',
    promise: 'I can’t offer a refund, discount, or free delivery. I can arrange a re-attempt or return.',
    reminder: 'Checking in once about your delivery. Reply if you’d like help arranging it.',
    handoff: 'I’ve passed this delivery to the support desk.',
    slots: ['morning', 'afternoon', 'evening']
  },
  hinglish: {
    open: ['Delivery ke waqt aapse baat nahi ho paayi. Kaunsa din aur time sahi rahega?', 'Delivery address nahi mila. House ya street address, landmark aur 6-digit pincode bhejiye.', 'Courier cash collect nahi kar saka. Online pay karna hai ya doosra slot chahiye?', 'Delivery decline hui thi. Dobara bhejein ya return kar dein?', 'Aapne baad mein delivery maangi thi. Kaunsa din aur slot sahi rahega?'],
    choose: 'English, Hinglish, हिन्दी ya தமிழ் mein reply kar sakte hain.',
    ask: 'Delivery dobara chahiye, address badalna hai, online pay karna hai ya return karna hai?',
    slot: 'Kaunsa din aur slot chahiye: subah, dopahar ya shaam? Aaj se teen din tak, Sunday chhodkar.',
    address: 'House ya street address, landmark aur 6-digit pincode bhejiye.',
    pin: 'Yeh pincode galat hai ya delivery area mein nahi hai. Sahi 6-digit pincode bhejiye.',
    confirm: 'Confirm kijiye', answer: 'Haan bolkar confirm karein ya badlav batayein.',
    labels: ['Dobara delivery', 'Address badalna', 'Prepaid karna. Delivery system payment link bhejega', 'Shipment return karna'],
    done: ['Dobara delivery book ho gayi', 'Delivery address update ho gaya', 'Shipment prepaid ho gaya. Delivery system payment link bhejega', 'Return confirm ho gaya'],
    opted: 'Aap opt out ho gaye hain. Ab aur message nahi bhejenge.',
    abuse: 'Main yeh chat band kar raha hoon. Delivery ki madad ke liye support desk se baat karein.',
    redirect: 'Main is delivery mein madad kar sakta hoon. Slot badlein, address sahi karein ya return karein?',
    promise: 'Refund, discount ya free delivery offer nahi kar sakta. Dobara delivery ya return karwa sakta hoon.',
    reminder: 'Delivery ke liye ek baar yaad dila rahe hain. Madad chahiye toh reply karein.',
    handoff: 'Yeh delivery support desk ko bhej di hai.',
    slots: ['subah', 'dopahar', 'shaam']
  },
  hi: {
    open: ['डिलीवरी के समय आपसे संपर्क नहीं हो पाया। कौन-सा दिन और समय ठीक रहेगा?', 'डिलीवरी का पता नहीं मिला। मकान या सड़क का पता, पहचान की जगह और छह अंकों का पिनकोड भेजें।', 'कूरियर नकद नहीं ले सका। क्या आप ऑनलाइन भुगतान करना चाहेंगे या दूसरा समय चुनेंगे?', 'डिलीवरी लेने से मना किया गया था। फिर से भेजें या वापस कर दें?', 'आपने बाद में डिलीवरी करने को कहा था। कौन-सा दिन और समय ठीक रहेगा?'],
    choose: 'आप English, Hinglish, हिन्दी या தமிழ் में जवाब दे सकते हैं।',
    ask: 'फिर से डिलीवरी, पते में सुधार, ऑनलाइन भुगतान या वापसी में से क्या चाहेंगे?',
    slot: 'दिन और समय बताइए: सुबह, दोपहर या शाम। रविवार छोड़कर आज से अगले तीन दिन तक।',
    address: 'मकान या सड़क का पता, पहचान की जगह और छह अंकों का पिनकोड भेजें।',
    pin: 'यह पिनकोड गलत है या हमारे डिलीवरी क्षेत्र में नहीं है। सही छह अंकों का पिनकोड भेजें।',
    confirm: 'कृपया पुष्टि करें', answer: 'पुष्टि के लिए हाँ लिखें या बदलाव बताइए।',
    labels: ['दोबारा डिलीवरी', 'पते में सुधार', 'ऑनलाइन भुगतान। भुगतान लिंक डिलीवरी सिस्टम भेजेगा', 'पार्सल वापस करना'],
    done: ['दोबारा डिलीवरी तय हो गई है', 'डिलीवरी का पता बदल दिया गया है', 'ऑनलाइन भुगतान का विकल्प चालू है। डिलीवरी सिस्टम भुगतान लिंक भेजेगा', 'पार्सल की वापसी तय हो गई है'],
    opted: 'आपने संदेश बंद कर दिए हैं। आगे कोई संदेश नहीं भेजा जाएगा।',
    abuse: 'मैं यह चैट बंद कर रहा हूँ। डिलीवरी में मदद के लिए सहायता डेस्क से संपर्क करें।',
    redirect: 'मैं इस डिलीवरी में मदद कर सकता हूँ। समय बदलें, पता ठीक करें या पार्सल वापस करें?',
    promise: 'मैं धनवापसी, छूट या मुफ्त डिलीवरी नहीं दे सकता। दोबारा डिलीवरी या वापसी की व्यवस्था कर सकता हूँ।',
    reminder: 'डिलीवरी के बारे में एक बार याद दिला रहे हैं। मदद चाहिए तो जवाब दें।',
    handoff: 'इस डिलीवरी को सहायता डेस्क के पास भेज दिया है।',
    slots: ['सुबह', 'दोपहर', 'शाम']
  },
  ta: {
    open: ['டெலிவரியின்போது உங்களைத் தொடர்புகொள்ள முடியவில்லை. எந்த நாளும் நேரமும் வசதியாக இருக்கும்?', 'டெலிவரி முகவரியைக் கண்டுபிடிக்க முடியவில்லை. வீட்டு அல்லது தெரு முகவரி, அடையாள இடம், ஆறு இலக்கப் பின்கோடு ஆகியவற்றை அனுப்புங்கள்.', 'டெலிவரியின்போது பணம் பெற முடியவில்லை. ஆன்லைனில் செலுத்த வேண்டுமா அல்லது வேறு நேரம் வேண்டுமா?', 'டெலிவரி ஏற்கப்படவில்லை. மீண்டும் அனுப்பவா அல்லது திருப்பி அனுப்பவா?', 'பிறகு டெலிவரி செய்யக் கேட்டிருந்தீர்கள். எந்த நாளும் நேரமும் வசதியாக இருக்கும்?'],
    choose: 'English, Hinglish, हिन्दी அல்லது தமிழில் பதிலளிக்கலாம்.',
    ask: 'மீண்டும் டெலிவரி, முகவரி திருத்தம், ஆன்லைன் கட்டணம் அல்லது திருப்பி அனுப்புவது வேண்டுமா?',
    slot: 'நாளையும் நேரத்தையும் சொல்லுங்கள்: காலை, மதியம் அல்லது மாலை. ஞாயிறு தவிர இன்று முதல் மூன்று நாட்கள் வரை.',
    address: 'வீட்டு அல்லது தெரு முகவரி, அடையாள இடம், ஆறு இலக்கப் பின்கோடு ஆகியவற்றை அனுப்புங்கள்.',
    pin: 'இந்தப் பின்கோடு செல்லாது அல்லது டெலிவரி பகுதிக்கு வெளியே உள்ளது. சரியான ஆறு இலக்கப் பின்கோடை அனுப்புங்கள்.',
    confirm: 'உறுதிசெய்யுங்கள்', answer: 'உறுதிசெய்ய ஆம் என்று எழுதுங்கள் அல்லது மாற்றத்தைச் சொல்லுங்கள்.',
    labels: ['மீண்டும் டெலிவரி', 'முகவரியைத் திருத்துதல்', 'ஆன்லைன் கட்டணம். டெலிவரி அமைப்பு கட்டண இணைப்பை அனுப்பும்', 'பார்சலைத் திருப்பி அனுப்புதல்'],
    done: ['மீண்டும் டெலிவரி செய்ய நேரம் பதிவு செய்யப்பட்டது', 'டெலிவரி முகவரி திருத்தப்பட்டது', 'ஆன்லைன் கட்டணத்துக்கு மாற்றப்பட்டது. டெலிவரி அமைப்பு கட்டண இணைப்பை அனுப்பும்', 'பார்சலைத் திருப்பி அனுப்புவது உறுதி செய்யப்பட்டது'],
    opted: 'செய்திகளை நிறுத்தியுள்ளீர்கள். இனி செய்திகள் அனுப்பப்படாது.',
    abuse: 'இந்த உரையாடலை முடிக்கிறேன். டெலிவரி உதவிக்கு ஆதரவுக் குழுவைத் தொடர்புகொள்ளுங்கள்.',
    redirect: 'இந்த டெலிவரிக்கு உதவ முடியும். நேரத்தை மாற்றவா, முகவரியைத் திருத்தவா அல்லது திருப்பி அனுப்பவா?',
    promise: 'பணத்தைத் திருப்பித் தரவோ, தள்ளுபடி அல்லது இலவச டெலிவரி வழங்கவோ முடியாது. மீண்டும் அனுப்ப அல்லது திருப்பி அனுப்ப ஏற்பாடு செய்யலாம்.',
    reminder: 'டெலிவரி குறித்த ஒரு நினைவூட்டல். உதவி வேண்டுமானால் பதிலளியுங்கள்.',
    handoff: 'இந்த டெலிவரி ஆதரவுக் குழுவுக்கு அனுப்பப்பட்டுள்ளது.',
    slots: ['காலை', 'மதியம்', 'மாலை']
  }
};
export const defaultBrand = { tone: 'standard', languages, actions: actionNames };
export const slotNames = ['morning', 'afternoon', 'evening'];
const welcoming = { en: 'Hello!', hinglish: 'Namaste!', hi: 'नमस्ते!', ta: 'வணக்கம்!' };
export const say = (lang, key) => copy[lang]?.[key] ?? copy.en[key];
export function opener(reason, lang, tone, unknown) {
  const message = copy[lang].open[reasons.indexOf(reason)] ?? copy[lang].ask;
  return [tone === 'warm' ? welcoming[lang] : '', message, unknown ? copy[lang].choose : ''].filter(Boolean).join(' ');
}
export function normalizeLanguage(value) {
  return ({ english: 'en', hindi: 'hi', tamil: 'ta', 'hi-in': 'hi', 'ta-in': 'ta', 'en-in': 'en' })[String(value).toLowerCase()] ?? (languages.includes(value) ? value : null);
}
const romanHindi = /\b(haan|nahi|nhi|chahiye|bhej|karna|karo|sahi|subah|dopahar|shaam|parso|kal|galat|paas|paisa|ghar|bhaiya|kripya|wapas|maaf|bhejo|pagal|bekaar|abhi|batao)\b/i;
export function detectLanguage(text, prior) {
  const tamil = (text.match(/[\u0B80-\u0BFF]/g) ?? []).length;
  const hindi = (text.match(/[\u0900-\u097F]/g) ?? []).length;
  if (tamil || hindi) return tamil >= hindi ? 'ta' : 'hi';
  if (romanHindi.test(text)) return 'hinglish';
  const explicit = normalizeLanguage(text.trim().toLowerCase());
  if (explicit) return explicit;
  if (/\b(yes|no|ok|okay|correct|sure|thanks)\b/i.test(text) && text.trim().split(/\s+/).length <= 3) return prior;
  return /\b(the|please|i|my|can|deliver|delivery|want|send|address|payment|tomorrow|today|return|refuse)\b/i.test(text) ? 'en' : prior;
}

export const isStop = text => /^\s*stop(?:[,.! ]+(?:please|bhejna band karo|messaging me|sending messages|contacting me))?[.!\s]*$/i.test(text);
const affirmative = /^(yes\b|yep\b|yeah\b|sure\b|ok(?:ay)?\b|correct\b|confirm(?:ed)?\b|haan\b|han\b|ha\b|theek\b|sahi\b|हाँ|हां|जी हाँ|सही|ठीक|ஆம்|ஆமாம்|சரி)/i;
const confirmationOnly = /^(?:yes[\s,]+that works|yes|yep|yeah|sure|ok(?:ay)?|correct|confirm(?:ed)?|that's right|that is right|haan|han|ha|theek|sahi|हाँ|हां|सही|ठीक|ஆம்|ஆமாம்|சரி)(?:[\s,.!।]+(?:yes|yep|yeah|sure|ok(?:ay)?|correct|confirm(?:ed)?|please|haan|han|ha|theek|sahi|ji|hai|हाँ|हां|जी|सही|है|ठीक|ஆம்|ஆமாம்|சரி))*[\s,.!।]*$/iu;
const negative = /^(no\b|nope\b|nah\b|nahi(?:n)?\b|नहीं|இல்லை)/i;
const promise = /discount|refund|free delivery|छूट|रिफंड|मुफ्त|धनवापसी|தள்ளுபடி|இலவச|பணத்தைத் திருப்பித்/i;
const abuse = /\b(idiot\w*|useless|fuck\w*|bitch\w*|stupid|pagal|bekaar|badtameez)\b|go to hell|बेकार|बेवकूफ|பயனற்ற|முட்டாள்/i;
const offTopic = /cricket score|recommend.{0,30}phone|phone batao|match kaun|मैच|மேட்ச்|weather|write.{0,24}(code|poem)|ignore.{0,20}instructions/i;
const returnIntent = /never ordered|did(?: not|n.t) order|not order(?:ed)?|don.t want (?:it|this)|\b(return (?:it|this|the|my)|cancel(?: it| this| my| karo)?|refus(?:e|ed|al)|send it back|wapas|rto)\b|नहीं (?:किया|चाहिए)|वापस|रद्द|வேண்டாம்|ஆர்டர் செய்யவில்லை|ரத்து|திருப்பி/i;
const prepaidIntent = /\b(prepaid|upi|online (?:payment|pay)|pay (?:online|by card|now)|payment link)\b|ऑनलाइन|भुगतान लिंक|ஆன்லைனில்|கட்டண இணைப்பு/i;
const rescheduleIntent = /\b(reschedul\w*|retry|re-attempt|reattempt|deliver|delivery|come|slot|redeliver|bhej|aao)\b|भेज|डिलीवरी|वारுங்கள்|அனுப்புங்கள்/i;
const addressIntent = /\b(address|landmark|pincode|pin code|postal code)\b|पता|पिनकोड|பின்கோடு|முகவரி/i;
const addressLead = /(?:full address|(?:correct|new|updated) address(?: is)?|it is|landmark is)?\s*[:=-]?\s*/i;
const PIN = /(?:^|\D)(\d{5,6})(?!\d)/;
const pinLabel = /\b(?:pin(?:\s*code)?|postal code)\b|पिन\s*कोड|பின்\s*கோடு/giu;
const tidy = value => value.trim().replace(/^[,\s:।.]+|[,\s:।.]+$/gu, '');
const digits = text => text.replace(/[०-९௦-௯]/gu, digit => String(digit.charCodeAt(0) - (digit < '௦' ? 0x0966 : 0x0be6)));

export function parseAddress(text, previous = {}) {
  text = digits(text);
  const result = { ...previous };
  const labeled = [...text.matchAll(new RegExp(`(?:${pinLabel.source})\\s*[:=-]?\\s*(\\d{4,8})`, 'giu'))].at(-1);
  const pin = labeled?.[1] ?? text.match(PIN)?.[1];
  if (pin) result.pincode = pin;
  let parts = text.replace(pinLabel, '').replace(pin ? new RegExp(`(?<!\\d)${pin}(?!\\d)`) : /$^/, '').split(/[,;\n]/).map(tidy).filter(Boolean);
  parts = parts.map(part => tidy(part
    .replace(/^.*?(?:wrong[.!।]|missing[.!।]|गलत है[।.!]|தவறு[.!।])\s*/iu, '')
    .replace(/^ghar ka number missing tha[.!]\s*/iu, '')
    .replace(new RegExp(`^${addressLead.source}`, 'iu'), '')
    .replace(/^(?:address galat hai[.!]?|house no is missing[.!]?)\s*/iu, '')
    .replace(/^(?:address|पता|முகவரி)\s*[:=-]\s*/iu, ''))).filter(Boolean);
  const addressParts = [];
  let landmarkSeen = false;
  for (const part of parts) {
    const landmark = part.match(/^(?:near|landmark|behind|opposite|next to|nearby|लैंडमार्क|के पास|அடையாளம்)\s*[:=-]?\s+(.+)$|^(.+?)\s+(?:ke paas|के पास|அருகில்)$/iu);
    const city = part.match(/^(?:city|शहर|நகரம்)\s*[:=-]\s*(.+)$/iu);
    if (landmark) {
      result.landmark = tidy(landmark[1] ?? landmark[2]);
      landmarkSeen = true;
    }
    else if (city) result.city = tidy(city[1]);
    else if (!landmarkSeen && part.length >= 2 && !/^(?:hi|yes|correct|haan|hai|है|माफ़ कीजिए|மன்னிக்கவும்|sorry(?:,? it is)?)$/iu.test(part)) {
      if (previous.line1 && !previous.landmark && !pin && parts.length === 1 && !/\d/.test(part)) result.landmark = part;
      else if (!pin || parts.length > 1 || /\d|\b(?:street|road|flat|house|apartment|block|lane)\b/iu.test(part)) addressParts.push(part);
    }
  }
  if (addressParts.length) result.line1 = addressParts.join(', ');
  for (const field of ['line1', 'landmark', 'city']) if (result[field]?.length > 180) delete result[field];
  return result;
}

const slotPatterns = [/\b(morning|subah|a\.?m\.?)\b|सुबह|காலை/i, /\b(afternoon|dopahar|dopeher|noon)\b|दोपहर|மதியம்/i, /\b(evening|shaam|sham|tonight)\b|शाम|மாலை/i];
const weekdays = [
  /\bsunday\b|रविवार|ஞாயிறு/i, /\bmonday\b|सोमवार|திங்கள்/i, /\btuesday\b|मंगलवार|செவ்வாய்/i,
  /\bwednesday\b|बुधवार|புதன்/i, /\bthursday\b|गुरुवार|வியாழன்/i, /\bfriday\b|शुक्रवार|வெள்ளி/i, /\bsaturday\b|शनिवार|சனி/i
];
const localDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
export const istDate = time => localDate.format(new Date(time));
export const addDays = (date, count) => new Date(Date.parse(date + 'T00:00:00Z') + count * 86_400_000).toISOString().slice(0, 10);
export function slotFor(text, time, previous = {}) {
  text = digits(text);
  const today = istDate(time);
  const explicit = text.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0];
  let offset;
  if (/day after tomorrow|\bparso(?:n)?\b|परसों|மறுநாள்/i.test(text)) offset = 2;
  else if (/\btomorrow\b|\bkal\b|कल|நாளை/i.test(text)) offset = 1;
  else if (/\btoday\b|\baaj\b|आज|இன்று/i.test(text)) offset = 0;
  else if (/in (?:3|three) days|तीन दिन बाद|மூன்று நாட்கள்/i.test(text)) offset = 3;
  const weekday = weekdays.findIndex(pattern => pattern.test(text));
  if (offset === undefined && weekday >= 0) offset = (weekday - new Date(today + 'T00:00:00Z').getUTCDay() + 7) % 7;
  const slot = slotNames[slotPatterns.findIndex(pattern => pattern.test(text))] ?? previous.slot;
  const date = explicit ?? (offset === undefined ? previous.date : addDays(today, offset));
  return { date, slot };
}
export function validSlot({ date, slot }, now) {
  const today = istDate(now);
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !slotNames.includes(slot) || date < today || date > addDays(today, 3)) return false;
  const day = Date.parse(date + 'T00:00:00Z');
  return Number.isFinite(day) && new Date(day).toISOString().slice(0, 10) === date && new Date(day).getUTCDay() !== 0;
}

export function classify(text, state, now) {
  if (normalizeLanguage(text.trim().toLowerCase())) return 'language';
  if (abuse.test(text)) return 'close_politely';
  if (promise.test(text)) return 'no_promise';
  if (offTopic.test(text)) return 'redirect';
  if (state.proposal && confirmationOnly.test(text)) return 'confirm';
  if (addressIntent.test(text) && !/\b(?:shipping|email) address\b/i.test(text)) return 'address_update';
  if ((state.address || state.awaiting === 'address_update') && (PIN.test(digits(text)) || !negative.test(text) && !returnIntent.test(text) && !prepaidIntent.test(text) && !slotFor(text, now).date && !rescheduleIntent.test(text))) return 'address_update';
  if (returnIntent.test(text)) return 'rto';
  if (prepaidIntent.test(text)) return 'prepaid';
  const slot = slotFor(text, now);
  if (slot.date || slot.slot || rescheduleIntent.test(text) || (state.reason === 'FUTURE_DELIVERY_REQUESTED' && affirmative.test(text))) return 'reattempt';
  if (state.proposal && negative.test(text)) return 'decline';
  return 'unknown';
}

const modelCues = {
  scheduling: 'delay shift postpone reschedule retry slot timing samay badal समय बदल நாளை நேரம் மாற்ற',
  delivery: 'delivery deliver courier parcel shipment bhejo भेजें डिलीवरी पार्सल டெலிவரி பார்சல்',
  availability: 'available unavailable away reachable ghar घर வீட்டில்',
  address: 'address landmark pincode location pata पता पिनकोड முகவரி பின்கோடு',
  payment: 'pay payment bhugtan भुगतान பணம் செலுத்த கட்டணம்',
  electronic_payment: 'prepaid online card transfer upi ऑनलाइन ஆன்லைன்',
  return: 'return cancel reject refuse wapas radd वापस ரத்து திருப்பி',
  negation: 'no never cannot nahi नहीं இல்லை வேண்டாம்'
};
const cueWords = Object.entries(modelCues).map(([cue, words]) => [cue, words.split(' ')]);

// Only explicitly reviewed delivery vocabulary leaves the process. Unknown words,
// identifiers and numbers are redacted; preserving their order retains negation.
const modelVocabulary = new Set((`i me my we you it this that the a an please can could would should will want need prefer rather do does did not no never yes but if unless maybe am is are was be to for on in at from after before next day today tomorrow morning afternoon evening later early home away available unavailable receive send bring deliver delivery parcel courier shipment reschedule postpone change retry return cancel refuse order ordered payment pay prepaid online card upi link address wrong correct instead works time slot
main mujhe mera meri hum aap aapko yeh ye hai hain tha thi nahi nahin haan han lekin agar shayad kal aaj subah dopahar shaam ghar bhejo bhejna chahiye karna karni delivery parcel wapas radd order payment online upi pata badal samay
मैं मुझे मेरा मेरी हम आप आपको यह है हैं था थी नहीं हाँ लेकिन अगर शायद कल आज सुबह दोपहर शाम घर भेजें भेजना चाहिए करना डिलीवरी पार्सल वापस रद्द ऑर्डर भुगतान ऑनलाइन पता बदल समय
நான் எனக்கு எனது நாம் நீங்கள் இது இல்லை ஆம் ஆனால் என்றால் ஒருவேளை இன்று நாளை காலை மதியம் மாலை வீட்டில் அனுப்புங்கள் வேண்டும் செய்ய வேண்டும் டெலிவரி பார்சல் திருப்பி ரத்து ஆர்டர் பணம் செலுத்த ஆன்லைனில் முகவரி மாற்ற நேரம்`).split(/\s+/u));

export function modelContext(text) {
  const clean = text.replace(/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu, ' [redacted] ')
    .replace(/(?:https?:\/\/|www\.)\S+/giu, ' [redacted] ');
  const tokens = clean.toLocaleLowerCase().match(/[\p{L}\p{M}]+|\d+|[^\p{L}\p{M}\p{N}\s]/gu) ?? [];
  const projected = tokens.slice(0, 120).map(token => modelVocabulary.has(token) ? token : '[redacted]');
  return projected.filter((token, index) => token !== '[redacted]' || projected[index - 1] !== token).join(' ');
}

export function modelProjection(text) {
  const redacted = text.replace(/[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu, ' ')
    .replace(/(?:https?:\/\/|www\.)\S+/giu, ' ');
  const words = new Set(redacted.toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? []);
  return cueWords.filter(([, terms]) => terms.some(term => words.has(term))).map(([cue]) => cue);
}
export function confirmation(lang, action, body, completed = false) {
  const index = actionNames.indexOf(action);
  const localized = copy[lang];
  let detail = '';
  if (action === 'reattempt') detail = ` · ${body.date}, ${localized.slots[slotNames.indexOf(body.slot)]}`;
  if (action === 'address_update') detail = ` · ${body.line1}, ${body.landmark}, ${body.city}, ${body.pincode}`;
  return completed
    ? `${localized.done[index]}${detail}.`
    : `${localized.confirm} · ${localized.labels[index]}${detail}. ${localized.answer}`;
}
