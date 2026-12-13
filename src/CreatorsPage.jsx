import React, { useEffect, useState } from 'react';
import { GLOBAL_STYLE } from './styles/global-style.js';
import { fetchAccessSession } from './lib/billing.js';
import CreatorApplicationForm from './components/CreatorApplicationForm.jsx';

/** /creators: pública (funciona deslogado). Logado, o e-mail da conta vem preenchido. */
export default function CreatorsPage() {
  const [email, setEmail] = useState('');

  useEffect(() => {
    document.title = 'Seja um Moont Creator — Moont';
    let cancelled = false;
    fetchAccessSession({ allowDevFallback: false })
      .then((session) => { if (!cancelled && typeof session?.email === 'string') setEmail(session.email); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg-base)', color: 'var(--text-primary)', fontFamily: 'var(--font-ui)' }}>
      <style>{GLOBAL_STYLE}</style>
      <main style={{ maxWidth: 640, margin: '0 auto', padding: '48px 24px 96px', display: 'grid', gap: 24 }}>
        <a href="/" style={{ color: 'inherit', fontFamily: 'var(--font-mono)', fontSize: 12, letterSpacing: '0.08em', textTransform: 'uppercase', textDecoration: 'none' }}>Moont</a>
        <header style={{ display: 'grid', gap: 10 }}>
          <p className="vc-eyebrow" style={{ margin: 0 }}>Programa de parceria</p>
          <h1 style={{ margin: 0, fontSize: 36, lineHeight: 1.1, fontWeight: 600, letterSpacing: '-0.03em' }}>Seja um Moont Creator</h1>
          <p style={{ margin: 0, fontSize: 16, lineHeight: 1.5, color: 'var(--text-muted)' }}>
            Crie conteúdo, produza para marcas ou tenha uma agência? Conte quem você é e como podemos trabalhar juntos.
          </p>
        </header>
        <CreatorApplicationForm initialEmail={email} />
      </main>
    </div>
  );
}
