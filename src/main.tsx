import { createRoot } from 'react-dom/client';
import { App } from './App';
import { applyBrandTheme } from './brand';
import './styles.css';

applyBrandTheme();
createRoot(document.getElementById('root')!).render(<App />);
