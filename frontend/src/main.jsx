import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '../../store/static/store/css/shop.css';
import '../../store/static/store/css/motion.css';
import '../../store/static/store/css/midnight-theme.css';
import './app.css';
import App from './App.jsx';
import { StoreProvider } from './store.jsx';
import ErrorBoundary from './ErrorBoundary.jsx';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <ErrorBoundary><StoreProvider><App /></StoreProvider></ErrorBoundary>
    </BrowserRouter>
  </React.StrictMode>,
);
