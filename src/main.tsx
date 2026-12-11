import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { installPointerFx } from './fx';
import './index.css';

installPointerFx();
createRoot(document.getElementById('root')!).render(<App />);
