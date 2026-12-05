import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { ModalDialog } from '../src/components/ModalDialog';
import { StatusBadge } from '../src/components/StatusBadge';
import { AuthProvider } from '../src/lib/auth-context';
import { LoginPage } from '../src/pages/LoginPage';

describe('admin-web React 19 components', () => {
  it('renders StatusBadge with semantic label formatting', () => {
    const html = renderToStaticMarkup(<StatusBadge status="OPS_ESCALATED" />);
    assert.ok(html.includes('OPS ESCALATED'));
    assert.ok(html.includes('bg-rose-100'));
  });

  it('renders native <dialog> ModalDialog with accessible aria-labelledby heading', () => {
    const html = renderToStaticMarkup(
      <ModalDialog open={false} onClose={() => {}} title="Verify Associate">
        <p>KYC details</p>
      </ModalDialog>
    );
    assert.ok(html.includes('<dialog'));
    assert.ok(html.includes('aria-labelledby='));
    assert.ok(html.includes('Verify Associate'));
    assert.ok(html.includes('Close Verify Associate'));
  });

  it('renders LoginPage with accessible semantic <main>, <h1>, labels, and autocomplete attributes', () => {
    const html = renderToStaticMarkup(
      <MemoryRouter>
        <AuthProvider>
          <LoginPage />
        </AuthProvider>
      </MemoryRouter>
    );
    assert.ok(html.includes('<main'));
    assert.ok(html.includes('<h1'));
    assert.ok(html.includes('CareBridge Ops Console'));
    assert.ok(html.includes('for="admin-email"'));
    assert.ok(html.includes('autoComplete="email"') || html.includes('autocomplete="email"'));
    assert.ok(
      html.includes('autoComplete="current-password"') ||
        html.includes('autocomplete="current-password"')
    );
  });
});
