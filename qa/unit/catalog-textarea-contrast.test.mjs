import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveTextareaPaint } from '../catalog-textarea-contrast.mjs';
const layer = {
  backgroundColor: 'rgb(255, 255, 255)',
  backgroundImage: 'none',
  opacity: '1',
  filter: 'none',
  backdropFilter: 'none',
  mixBlendMode: 'normal',
};
const rendered = {
  visible: true,
  obscured: false,
  disabled: false,
  textShadow: 'none',
  color: 'rgb(18, 43, 51)',
  textFillColor: 'rgb(18, 43, 51)',
  fontSize: 12.8,
  fontWeight: 700,
  ancestors: [layer],
};
test('normal small bold text uses AA 4.5:1, not the large-text exemption', () => {
  const r = resolveTextareaPaint(rendered);
  assert.equal(r.status, 'PASS');
  assert.equal(r.required, 4.5);
  assert.deepEqual(r.background, [255, 255, 255, 1]);
});
test('actual painted text fill takes priority over inherited color', () => {
  const r = resolveTextareaPaint({ ...rendered, textFillColor: 'rgb(255,255,255)' });
  assert.equal(r.status, 'FAIL');
  assert.equal(r.ratio, 1);
});
test('foreground alpha is composited rather than evaluated as opaque black', () => {
  const r = resolveTextareaPaint({ ...rendered, textFillColor: 'rgba(0,0,0,0.5)' });
  assert.deepEqual(r.effective_foreground, [127.5, 127.5, 127.5, 1]);
  assert.equal(r.status, 'FAIL');
});
test('selection highlight alpha is composed over the actual textarea background', () => {
  const r = resolveTextareaPaint(
    { ...rendered, selection: { color: 'rgb(0,0,0)', backgroundColor: 'rgba(188,226,224,0.5)' } },
    true,
  );
  assert.deepEqual(r.background, [221.5, 240.5, 239.5, 1]);
  assert.equal(r.status, 'PASS');
});
test('unresolved opacity, overlay, image or filter is NOT VERIFIED, never assumed white', () => {
  for (const m of [
    { ...rendered, obscured: true },
    { ...rendered, ancestors: [{ ...layer, opacity: '0.5' }] },
    { ...rendered, ancestors: [{ ...layer, backgroundImage: 'linear-gradient(red,blue)' }] },
    { ...rendered, ancestors: [{ ...layer, filter: 'blur(1px)' }] },
    { ...rendered, ancestors: [{ ...layer, backgroundColor: 'rgba(0,0,0,0)' }] },
  ])
    assert.equal(resolveTextareaPaint(m).status, 'NOT VERIFIED');
});
