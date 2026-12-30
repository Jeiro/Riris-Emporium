import { useEffect, useState } from 'react';
import { ImageDown } from 'lucide-react';
import { assertStoreWritable } from '../../lib/previewWrites';
import { runBackfill } from '../../lib/photoBackfill';
import { liveBackfillDeps } from '../../services/photoBackfillService';
import { Button } from '../ui/button';

const CONFIRM_TEXT =
  'Make every product photo smaller (1600px WebP) and delete the full-size originals? Photos stay the same to customers. This takes a minute.';

// Leaving mid-run is safe (a re-run finishes the rest), but warn anyway.
function warnBeforeLeaving(event: BeforeUnloadEvent) {
  event.preventDefault();
}

export function ShrinkPhotosButton({ onDone }: { onDone?: () => void }) {
  const [running, setRunning] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  useEffect(() => {
    if (!running) return;
    window.addEventListener('beforeunload', warnBeforeLeaving);
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving);
  }, [running]);

  const run = async () => {
    try {
      assertStoreWritable();
    } catch (error) {
      setStatus(error instanceof Error ? error.message : String(error));
      return;
    }
    if (!window.confirm(CONFIRM_TEXT)) return;
    setRunning(true);
    setStatus('Looking for photos…');
    try {
      const result = await runBackfill(liveBackfillDeps, (done, total) => {
        setStatus(total === 0 ? 'All photos are already small.' : `Shrinking ${Math.min(done + 1, total)} of ${total}…`);
      });
      const failed = result.failed.length ? ` ${result.failed.length} failed.` : '';
      setStatus(`Done: ${result.shrunk} photos made smaller.${failed}`);
      if (result.failed.length) console.warn('Shrink old photos failures', result.failed);
    } catch (error) {
      setStatus(`Stopped: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setRunning(false);
      // Products now point at the new files: reload the list so no thumbnail shows a deleted original.
      onDone?.();
    }
  };

  return (
    <div className="flex flex-col items-start sm:items-end gap-1">
      <Button
        type="button"
        variant="outline"
        onClick={run}
        disabled={running}
        className="border-[#D4C4A8] text-[#5D3A1A] rounded-xl h-12 px-5"
      >
        <ImageDown size={18} className="mr-2" />
        {running ? 'Working…' : 'Shrink old photos'}
      </Button>
      {status && (
        <p role="status" className="text-xs text-[#A67B5B]">
          {status}
        </p>
      )}
    </div>
  );
}
