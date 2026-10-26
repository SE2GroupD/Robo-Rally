import { StrictMode, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';
import { BrowserRouter } from 'react-router-dom';
import { WebSocketProvider } from './app/WebSocketProvider';

createRoot(document.getElementById('root')!).render(
  createElement(StrictMode, null, createElement(BrowserRouter, null, createElement(WebSocketProvider, null, createElement(App)))),
);
