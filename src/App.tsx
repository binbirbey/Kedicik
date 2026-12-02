import { useCallback, useState } from 'react';
import HomeShell from '@/components/real-estate/home-shell';
import { BootScreen } from '@/components/real-estate/boot-screen';

function App() {
  const [ready, setReady] = useState(false);
  const completeBoot = useCallback(() => setReady(true), []);

  return <>{!ready && <BootScreen onComplete={completeBoot} />}<HomeShell /></>;
}

export default App;
