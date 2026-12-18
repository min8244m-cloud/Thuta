import React, {useEffect, useState} from 'react';
import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {ErrorBoundary} from './components/ErrorBoundary.tsx';
import './index.css';

const RootApp: React.FC = () => {
  const [needRefresh, setNeedRefresh] = useState(false);
  const [updateFn, setUpdateFn] = useState<(() => Promise<void>) | null>(null);

  useEffect(() => {
    const updateSW = registerSW({
      onNeedRefresh() {
        setNeedRefresh(true);
        setUpdateFn(() => () => updateSW(true));
      },
      onOfflineReady() {
        // Offline shell precached cleanly
      },
    });
  }, []);

  return (
    <ErrorBoundary>
      <App
        swNeedRefresh={needRefresh}
        onSwUpdate={() => {
          if (updateFn) void updateFn();
        }}
        onSwDismiss={() => setNeedRefresh(false)}
      />
    </ErrorBoundary>
  );
};

createRoot(document.getElementById('root')!).render(<RootApp />);
