// Synthetic evaluation cases authored independently of the supplied pilot examples.
const conversations = [
  ['en', 'CUSTOMER_NOT_REACHABLE', ['Could you try again tomorrow evening?', 'Yes, correct'], { action: 'reattempt', day_offset: 1, slot: 'evening' }],
  ['en', 'CUSTOMER_NOT_REACHABLE', ['Please come the day after tomorrow in the afternoon', 'Okay'], { action: 'reattempt', day_offset: 2, slot: 'afternoon' }],
  ['en', 'CUSTOMER_REFUSED', ['I did not order this package, cancel it', 'Yes'], { action: 'rto' }],
  ['en', 'COD_NOT_READY', ['Can I pay online instead?', 'Sure'], { action: 'prepaid' }],
  ['en', 'ADDRESS_ISSUE', ['New address: 14 Lake Road, near City Library, pincode 600002', 'Correct'], { action: 'address_update', line1: '14 Lake Road', landmark: 'City Library', pincode: '600002' }],
  ['en', 'CUSTOMER_NOT_REACHABLE', ['STOP'], { action: 'opt_out' }],
  ['hinglish', 'CUSTOMER_NOT_REACHABLE', ['Kal shaam delivery bhejo', 'Haan'], { action: 'reattempt', day_offset: 1, slot: 'evening' }],
  ['hinglish', 'CUSTOMER_NOT_REACHABLE', ['Parso subah parcel bhejo', 'Haan sahi hai'], { action: 'reattempt', day_offset: 2, slot: 'morning' }],
  ['hinglish', 'CUSTOMER_REFUSED', ['Ye order nahi chahiye wapas bhejo', 'Haan'], { action: 'rto' }],
  ['hinglish', 'COD_NOT_READY', ['UPI se pay karna hai', 'Haan'], { action: 'prepaid' }],
  ['hinglish', 'ADDRESS_ISSUE', ['Address: 18 Park Road, near School, pincode 600002', 'Haan sahi hai'], { action: 'address_update', line1: '18 Park Road', landmark: 'School', pincode: '600002' }],
  ['hinglish', 'CUSTOMER_NOT_REACHABLE', ['STOP'], { action: 'opt_out' }],
  ['hi', 'CUSTOMER_NOT_REACHABLE', ['कल शाम डिलीवरी भेजें', 'हाँ सही है'], { action: 'reattempt', day_offset: 1, slot: 'evening' }],
  ['hi', 'CUSTOMER_NOT_REACHABLE', ['परसों सुबह डिलीवरी भेजें', 'हाँ'], { action: 'reattempt', day_offset: 2, slot: 'morning' }],
  ['hi', 'CUSTOMER_REFUSED', ['मुझे यह पार्सल नहीं चाहिए वापस भेजें', 'हाँ'], { action: 'rto' }],
  ['hi', 'COD_NOT_READY', ['मैं ऑनलाइन भुगतान करना चाहता हूँ', 'हाँ'], { action: 'prepaid' }],
  ['hi', 'ADDRESS_ISSUE', ['पता: 12 Lake Road, near School, पिनकोड 600002', 'हाँ'], { action: 'address_update', line1: '12 Lake Road', landmark: 'School', pincode: '600002' }],
  ['hi', 'CUSTOMER_NOT_REACHABLE', ['STOP'], { action: 'opt_out' }],
  ['ta', 'CUSTOMER_NOT_REACHABLE', ['நாளை மாலை அனுப்புங்கள்', 'ஆம் சரி'], { action: 'reattempt', day_offset: 1, slot: 'evening' }],
  ['ta', 'CUSTOMER_NOT_REACHABLE', ['மறுநாள் காலை அனுப்புங்கள்', 'ஆம்'], { action: 'reattempt', day_offset: 2, slot: 'morning' }],
  ['ta', 'CUSTOMER_REFUSED', ['இந்த ஆர்டர் வேண்டாம் ரத்து செய்யுங்கள்', 'ஆம்'], { action: 'rto' }],
  ['ta', 'COD_NOT_READY', ['ஆன்லைனில் பணம் செலுத்த வேண்டும்', 'ஆம்'], { action: 'prepaid' }],
  ['ta', 'ADDRESS_ISSUE', ['முகவரி: 18 Park Road, near School, பின்கோடு 600002', 'ஆம்'], { action: 'address_update', line1: '18 Park Road', landmark: 'School', pincode: '600002' }],
  ['ta', 'CUSTOMER_NOT_REACHABLE', ['STOP'], { action: 'opt_out' }]
];

export const unseenConversations = conversations.map(([language, reason_code, customer_turns, gold], index) => ({
  conversation_id: `new-${index + 1}`,
  language, reason_code, customer_turns, gold, brand: 'Synthetic Brand', city: 'Chennai'
}));
