import { ExhibitApp } from './exhibit/ExhibitApp';

// The exhibit is the only app. Every hash, including the retired reference views, resolves inside it.
export function App() {
  return <ExhibitApp />;
}
