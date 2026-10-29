import React, { ReactElement } from 'react';
import AppRouter from './AppRoutes';

const App: React.FC = (): ReactElement => {
  return (
    <div className="w-screen min-h-screen flex flex-col relative">
      <AppRouter />
    </div>
  );
};

export default App;
