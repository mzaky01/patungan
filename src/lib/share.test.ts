import { describe, expect, it } from 'vitest';
import { buildMessage } from './share';
import { splitBill } from './split';

describe('buildMessage', () => {
  it('lists everyone except the payer and names who to transfer to', () => {
    const people = [
      { id: 'a', name: 'Andi' },
      { id: 'b', name: 'Bela' },
    ];
    const result = splitBill(people, [{ id: 'i', name: 'Sate', price: 50000, qty: 1, sharedBy: [] }], {
      servicePct: 0,
      taxPct: 0,
      discount: 0,
      delivery: 0,
    });
    const message = buildMessage(result, 'Makan malam', 'a');
    expect(message).toContain('*Makan malam*');
    expect(message).toContain('- Bela: Rp 25.000');
    expect(message).not.toContain('- Andi');
    expect(message).toContain('Transfer ke Andi');
  });
});
