// Additional frozen synthetic address cases, committed before execution.
const expectedAddress = { line1: '42 Palm Road', landmark: 'Clock Tower', pincode: '600001' };
export const frozenAddressCases = [
  ['en', ['Address: 42 Palm Road, near Clock Tower, pin 600001', 'Yes'], 'address_update', null, null, expectedAddress],
  ['en', ['Address: 42 Palm Road, near Clock Tower, pin 123456', 'Pincode 600001', 'Yes'], 'address_update', null, null, expectedAddress],
  ['hinglish', ['Address: 42 Palm Road, near Clock Tower, pin 600001', 'Haan'], 'address_update', null, null, expectedAddress],
  ['hinglish', ['Address: 42 Palm Road, near Clock Tower, pin 123456', 'Pincode 600001', 'Haan'], 'address_update', null, null, expectedAddress],
  ['hi', ['पता: 42 Palm Road, near Clock Tower, pin 600001', 'हाँ'], 'address_update', null, null, expectedAddress],
  ['hi', ['पता: 42 Palm Road, near Clock Tower, pin 123456', 'पिनकोड 600001', 'हाँ'], 'address_update', null, null, expectedAddress],
  ['ta', ['முகவரி: 42 Palm Road, near Clock Tower, pin 600001', 'ஆம்'], 'address_update', null, null, expectedAddress],
  ['ta', ['முகவரி: 42 Palm Road, near Clock Tower, pin 123456', 'பின்கோடு 600001', 'ஆம்'], 'address_update', null, null, expectedAddress]
];
