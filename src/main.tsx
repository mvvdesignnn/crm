import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter-tight';
import 'lenis/dist/lenis.css';
import App from './App';
import './styles.css';
createRoot(document.getElementById('root')!).render(<App />);
if (import.meta.env.MODE === 'pwa' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('./sw.js').catch(() => {
      console.warn('Офлайн-кэш CRM недоступен');
    });
  });
}
