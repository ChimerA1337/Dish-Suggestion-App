import { uuidV4, uuidV5 } from '../../src/models/uuid';

it('matches the known version 5 example', () => {
  // From RFC 4122 tools: uuid5(NAMESPACE_DNS, "python.org")
  expect(uuidV5('python.org', '6ba7b810-9dad-11d1-80b4-00c04fd430c8')).toBe('886313e1-3b8a-5372-9b90-0c9aee199e5d');
});

it('gives the same id for the same name and another for another', () => {
  const ns = '6ba7b810-9dad-11d1-80b4-00c04fd430c8';
  expect(uuidV5('åäö', ns)).toBe(uuidV5('åäö', ns));
  expect(uuidV5('a', ns)).not.toBe(uuidV5('b', ns));
  expect(uuidV5('a', ns)).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

it('makes version 4 ids', () => {
  expect(uuidV4()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  expect(uuidV4()).not.toBe(uuidV4());
});
