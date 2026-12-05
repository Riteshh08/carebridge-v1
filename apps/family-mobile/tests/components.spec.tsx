import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { PrimaryButton, StatusPill, WarmCard } from '../src/components/UiPrimitives';

describe('family-mobile React Native UI components', () => {
  it('renders WarmCard and PrimaryButton with accessible button role and label', () => {
    const html = renderToStaticMarkup(
      <WarmCard>
        <PrimaryButton label="Book Monthly Pack" onPress={() => {}} />
      </WarmCard>
    );
    assert.ok(html.includes('Book Monthly Pack'));
    assert.ok(html.includes('role="button"'));
  });

  it('renders PrimaryButton loading indicator and StatusPill formatted label', () => {
    const btnHtml = renderToStaticMarkup(
      <PrimaryButton label="Save" loading onPress={() => {}} variant="danger" />
    );
    assert.ok(btnHtml.includes('Loading...'));

    const pillHtml = renderToStaticMarkup(<StatusPill status="PENDING_REVIEW" />);
    assert.ok(pillHtml.includes('PENDING REVIEW'));
  });
});
