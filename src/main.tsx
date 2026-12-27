import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import {APP_CONFIG} from './config/app.config.ts';
import './index.css';

document.title = `${APP_CONFIG.name} — ${APP_CONFIG.title}`;
document
  .querySelector('meta[name="description"]')
  ?.setAttribute('content', APP_CONFIG.description);

createRoot(document.getElementById('root')!).render(<App />);
