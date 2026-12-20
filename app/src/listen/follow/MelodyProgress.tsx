import { useEffect, useState } from "react";
import { Card } from "../../ui/kit/basics.tsx";
import { MelodyLink } from "./MelodyLink.tsx";
import { MelodyResults } from "./MelodyResults.tsx";
import { melodyProgress } from "./progress.ts";
import { FOLLOW_KEY, readBook } from "./takes.ts";

const read = () => melodyProgress(readBook());
export function MelodyProgress() {
  const [results, setResults] = useState(read);
  useEffect(() => {
    const refresh = (event: StorageEvent) => {
      if (event.key === FOLLOW_KEY || event.key === null) setResults(read());
    };
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);
  if (!results) return null;
  return (
    <Card className="space-y-3 p-4 text-sm" data-testid="melody-progress">
      <h2 className="text-h3">Three-note melodies</h2>
      <MelodyResults results={results} />
      <MelodyLink onClose={() => setResults(read())} />
    </Card>
  );
}
