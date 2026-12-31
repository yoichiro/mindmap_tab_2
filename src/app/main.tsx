import React from 'react';
import { createRoot } from 'react-dom/client';
import '../ui/base.css';
import { applyTokens } from '../ui/tokens';
import App from './App';

applyTokens(document.documentElement);

const container = document.getElementById('root');
if (container) {
  createRoot(container).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}
