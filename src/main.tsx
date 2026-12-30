import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'framer-motion';
import './index.css';
import './store/progress';
import App from './App';

// Outlines are for people who move around with the keyboard, not for a mouse click followed by Escape.
const from = (how: string) => { document.documentElement.dataset.input = how; };
window.addEventListener('pointerdown', () => from('pointer'), true);
window.addEventListener('keydown', (e) => { if (e.key === 'Tab') from('keys'); }, true);

createRoot(document.getElementById('root')!).render(
  <StrictMode><MotionConfig reducedMotion="user"><App /></MotionConfig></StrictMode>,
);
